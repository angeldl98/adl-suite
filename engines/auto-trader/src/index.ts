import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import axios from 'axios';
import { v4 as uuid } from 'uuid';
import logger from './utils/logger';
import { metricsEndpoint, signalsDetected, signalsApproved, ordersCreated, pausesTriggered } from './lib/metrics';
import { pool } from './db/pool';
import { runMigrations } from './db/migrations';
import { detectForSymbol } from './services/detection';
import { computeNav } from './services/risk';
import { addError, getLastTradeTs, isPaused, recentErrors, setLastTradeTs, setPause } from './services/state';
import { EventTopics } from '@adl/trading-contracts';
import { publishEvent } from './lib/eventbus';
import { fetchBars } from './services/price';
import { insertBars, insertDecision, insertFeatures, insertSignalRaw, insertTradeContext, getState } from './services/store';
import { computeDaily } from './services/metrics';
import { refineRules } from './services/refinement';
import { Server } from 'http';

const serviceName = 'auto-trader';
const servicePort = Number(process.env.PORT) || 4320;
const intervalMs = (Number(process.env.AUTO_TRADING_INTERVAL_SECONDS) || 120) * 1000;
const enabled = process.env.AUTO_TRADING_ENABLED === 'true';
const symbols = (process.env.AUTO_TRADING_SYMBOLS || 'AAPL,SPY,QQQ,BTCUSD').split(',').map(s => s.trim()).filter(Boolean);
const minConfidence = Number(process.env.AUTO_MIN_CONFIDENCE || 0.75);
const symbolCooldownMinutes = Number(process.env.AUTO_SYMBOL_COOLDOWN_MINUTES || 45);
const maxRiskPct = Number(process.env.AUTO_MAX_RISK_PCT_NAV || 0.25) / 100;
const maxGrossExposurePct = Number(process.env.AUTO_MAX_GROSS_EXPOSURE_PCT_NAV || 30) / 100;
const brokerErrorLimit = Number(process.env.AUTO_BROKER_ERROR_LIMIT || 3);
const brokerErrorWindowMinutes = Number(process.env.AUTO_BROKER_ERROR_WINDOW_MINUTES || 30);
const dataSource = process.env.ALPACA_DATA_URL || 'https://data.alpaca.markets';
const mode = (process.env.MODE || 'worker').toLowerCase();
let shuttingDown = false;
let server: Server | null = null;
let loopTimer: NodeJS.Timeout | null = null;

function requireEnv(names: string[]) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) {
    logger.error('service_error', { reason: 'invalid_env', missing });
    process.exit(1);
  }
}

requireEnv(['PORT', 'MODE', 'EVENTBUS_URL', 'TRADING_DATABASE_URL', 'AUTO_TRADING_ENABLED']);

async function healthCheck() {
  return { status: 'ok', enabled, intervalMs, symbols, mode };
}

async function shouldPause(client: any) {
  if (await isPaused(client)) return true;
  const mismatches = await client.query(
    'SELECT count(*) FROM trading.reconcile_mismatches WHERE ts > now() - interval \'30 minutes\''
  );
  if (Number(mismatches.rows[0].count || 0) > 0) {
    await setPause(client, 30, 'reconcile_mismatch');
    pausesTriggered.inc();
    return true;
  }
  if (await recentErrors(client, brokerErrorWindowMinutes) > brokerErrorLimit) {
    await setPause(client, 30, 'broker_errors');
    pausesTriggered.inc();
    return true;
  }
  return false;
}

async function placeOrder(portfolioId: string, accountId: string, symbol: string, side: 'BUY' | 'SELL', qty: number, signalId: string) {
  const body = {
    portfolio_id: portfolioId,
    account_id: accountId,
    symbol,
    side,
    type: 'MARKET',
    quantity: qty,
    idempotency_key: `auto:${signalId}`,
    signal_id: signalId
  };
  await axios.post('http://engine-trading:4101/orders', body, { timeout: 8000 });
  ordersCreated.inc();
}

async function loop() {
  if (shuttingDown) return;
  const client = await pool.connect();
  try {
    if (!enabled) {
      logger.info('auto_trading_disabled', { service: serviceName, mode });
      return;
    }
    if (await shouldPause(client)) {
      logger.info('auto_trader_paused');
      return;
    }
    for (const symbol of symbols) {
      try {
        const bars = await fetchBars(symbol, 60, '5Min');
        await insertBars(client, bars.map(b => ({ symbol, timeframe: '5m', ts: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, source: dataSource })));
        const features = computeFeatures(bars);
        if (features.ts) {
          await insertFeatures(client, symbol, '5m', features.ts, 'v1', features.values);
        }
        const { signal: sig } = await detectForSymbol(symbol, bars);
        if (!sig) continue;
        signalsDetected.inc();
        await insertSignalRaw(client, { signalId: sig.id, symbol, horizon: 'intraday', side: sig.side, confidence: sig.confidence, reason: sig.reason, features: features.values });
        await publishEvent(EventTopics.trading.signalDetected, 'SIGNAL_DETECTED', { ...sig, ts: new Date().toISOString(), features: features.values });

        const disabled = (await getState(client, 'disabled_signals')) || [];
        if (disabled.includes(sig.reason)) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'disabled_rule' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'disabled_rule' });
          continue;
        }

        if (sig.confidence < minConfidence) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'low_confidence' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'low_confidence' });
          continue;
        }

        const lastTrade = await getLastTradeTs(client, symbol);
        if (lastTrade && Date.now() - lastTrade.getTime() < symbolCooldownMinutes * 60000) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'cooldown' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'cooldown' });
          continue;
        }

        const pf = await client.query('SELECT id, account_id FROM trading.portfolios ORDER BY created_at LIMIT 1');
        if (pf.rowCount === 0) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'no_portfolio' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'no_portfolio' });
          continue;
        }
        const portfolioId = pf.rows[0].id;
        const accountId = pf.rows[0].account_id;

        const navInfo = await computeNav(client, portfolioId);
        const price = bars.length ? bars[bars.length - 1].c : null;
        if (!price) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'no_price' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'no_price' });
          continue;
        }
        const riskPerTrade = navInfo.nav * maxRiskPct;
        const qty = Math.max(1, Math.floor(riskPerTrade / price));
        const projectedExposure = navInfo.exposure + qty * price;
        if (projectedExposure > navInfo.nav * maxGrossExposurePct) {
          await insertDecision(client, { signalId: sig.id, decision: 'REJECTED', reason: 'gross_exposure_limit' });
          await publishEvent(EventTopics.trading.signalRejected, 'SIGNAL_REJECTED', { ...sig, reason: 'gross_exposure_limit' });
          continue;
        }

        signalsApproved.inc();
        await insertDecision(client, { signalId: sig.id, decision: 'APPROVED', reason: 'approved', riskBudget: riskPerTrade });
        await publishEvent(EventTopics.trading.signalApproved, 'SIGNAL_APPROVED', {
          ...sig,
          qty,
          nav: navInfo.nav,
          risk_per_trade: riskPerTrade
        });

        if (enabled) {
          const orderId = uuid();
          await placeOrder(portfolioId, accountId, symbol, sig.side, qty, sig.id);
          await insertDecision(client, { signalId: sig.id, decision: 'APPROVED', reason: 'approved', riskBudget: riskPerTrade, orderId });
          await setLastTradeTs(client, symbol, new Date());
          await insertTradeContext(client, {
            orderId,
            signalId: sig.id,
            symbol,
            ts: new Date().toISOString(),
            portfolioEquity: navInfo.nav,
            exposureBefore: navInfo.exposure,
            exposureAfter: projectedExposure,
            volatility: features.values.volatility || 0,
            spread: features.values.spread || 0,
            session: inferSession(),
            features: features.values
          });
        }
      } catch (err: any) {
        const msg = err?.message || 'loop_error';
        logger.warn('auto_loop_error', { symbol, error: msg });
        await addError(client, msg);
      }
    }
  } catch (err: any) {
    logger.error('service_error', { error: err?.message });
  } finally {
    client.release();
    if (!shuttingDown) {
      loopTimer = setTimeout(loop, intervalMs);
    }
  }
}

function computeFeatures(bars: any[]) {
  if (!bars || !bars.length) return { ts: null, values: {} as Record<string, number> };
  const last = bars[bars.length - 1];
  const close = bars.map(b => b.c);
  const ma = (n: number) => (close.length >= n ? close.slice(-n).reduce((a, b) => a + b, 0) / n : close[close.length - 1]);
  const ma10 = ma(10);
  const ma20 = ma(20);
  const ma50 = ma(50);
  const high20 = Math.max(...bars.slice(-20).map(b => b.h));
  const volAvg = bars.slice(-20).reduce((a, b) => a + b.v, 0) / Math.min(20, bars.length);
  const mean = close.reduce((a, b) => a + b, 0) / close.length;
  const variance = close.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / close.length;
  const volatility = Math.sqrt(variance);
  const spread = last.h - last.l;
  return {
    ts: last.t,
    values: { ma10, ma20, ma50, high20, volAvg, volatility, spread }
  };
}

function inferSession() {
  const now = new Date();
  const h = now.getUTCHours();
  if (h >= 13 && h < 15) return 'open';
  if (h >= 15 && h < 18) return 'mid';
  if (h >= 18 && h < 21) return 'close';
  return 'off';
}

async function bootstrap() {
  if (mode !== 'worker') {
    logger.error('service_error', { reason: 'invalid_mode', mode });
    process.exit(1);
  }
  logger.info('service_start', { service: serviceName, mode, port: servicePort });
  await runMigrations(pool);
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(bodyParser.json({ limit: '1mb' }));
  app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));
  app.get('/metrics', metricsEndpoint());
  app.get('/health', async (_req, res) => res.json({ status: 'ok', mode }));
  app.get('/info', async (_req, res) => res.json(await healthCheck()));
  app.post('/metrics/performance/run', async (req, res) => {
    const date = req.body?.date || new Date().toISOString().slice(0, 10);
    const perf = await computeDaily(pool, date);
    const disabled = await refineRules(pool);
    res.json({ perf, disabled });
  });
  server = app.listen(servicePort, () => logger.info('service_ready', { service: serviceName, mode, port: servicePort }));
  loop();
}

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('service_stop', { service: serviceName, signal });
  if (loopTimer) clearTimeout(loopTimer);
  const finish = () =>
    pool
      .end()
      .catch(err => logger.warn('pool_end_failed', { error: err?.message }))
      .finally(() => process.exit(0));
  if (server) {
    server.close(finish);
  } else {
    finish();
  }
}

['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig as NodeJS.Signals, () => shutdown(sig)));

bootstrap().catch(err => {
  logger.error('service_error', { error: err?.message });
  shutdown('error');
});

