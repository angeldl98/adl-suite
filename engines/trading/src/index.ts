import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import logger from './utils/logger';
import { metricsEndpoint, client, registry } from './lib/metrics';
import { serviceName, servicePort } from './config';
import { pool } from './db/pool';
import { runMigrations } from './db/migrations';
import { EventTopics, OrderStatus } from '@adl/trading-contracts';
import { evaluateRisk } from './services/risk';
import { getLastPrice, insertPriceSnapshot } from './services/pricing';
import { getPortfolioSnapshot } from './services/portfolio';
import {
  appendOrderEvent,
  createOrder,
  findOrderByIdempotency,
  getOrder,
  insertSignal,
  updateOrderStatus
} from './services/orders';
import { createAccount, createPortfolio, seedCash, setRiskLimits } from './services/accounts';
import { enqueueOutbox } from './services/outbox';
import { computeAndStoreDailyPnl } from './services/pnl';
import { startOutboxPublisher } from './workers/outboxPublisher';
import { startEventConsumer } from './workers/eventConsumer';
import { Server } from 'http';
import { loadSystemGenesis, ensureBaselineSnapshot } from './services/genesis';

const app = express();
const mode = (process.env.MODE || 'http').toLowerCase();
let server: Server | null = null;
let shuttingDown = false;
const cleanup: Array<() => void> = [];
let genesisTs: string | null = null;

function requireEnv(names: string[]) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) {
    logger.error('service_error', { reason: 'invalid_env', missing });
    process.exit(1);
  }
}

requireEnv(['PORT', 'MODE', 'TRADING_DATABASE_URL', 'EVENTBUS_URL', 'ALPACA_KEY_ID', 'ALPACA_SECRET_KEY', 'ALPACA_BASE_URL']);

const orderCreated = new client.Counter({
  name: 'trading_orders_created_total',
  help: 'Total de órdenes creadas'
});
const orderRejected = new client.Counter({
  name: 'trading_orders_rejected_total',
  help: 'Órdenes rechazadas por riesgo u otros checks'
});
const signalCreated = new client.Counter({
  name: 'trading_signals_created_total',
  help: 'Señales creadas'
});
registry.registerMetric(orderCreated);
registry.registerMetric(orderRejected);
registry.registerMetric(signalCreated);

const orderSchema = z.object({
  portfolio_id: z.string().uuid(),
  account_id: z.string().uuid(),
  symbol: z.string(),
  side: z.enum(['BUY', 'SELL']),
  type: z.enum(['MARKET', 'LIMIT']),
  quantity: z.number().positive(),
  limit_price: z.number().positive().optional(),
  idempotency_key: z.string().min(6),
  signal_id: z.string().uuid().optional()
});

const signalSchema = z.object({
  portfolio_id: z.string().uuid(),
  symbol: z.string(),
  side: z.enum(['BUY', 'SELL']),
  strength: z.number().optional(),
  source: z.string().optional(),
  note: z.string().optional()
});

const accountSchema = z.object({
  name: z.string(),
  base_currency: z.string().optional()
});

const portfolioSchema = z.object({
  account_id: z.string().uuid(),
  name: z.string()
});

const riskSchema = z.object({
  account_id: z.string().uuid(),
  limits: z.object({
    max_position_pct_nav: z.number().optional(),
    max_gross_exposure_pct_nav: z.number().optional(),
    max_daily_loss: z.number().optional(),
    max_open_orders: z.number().optional(),
    allowlist: z.array(z.string()).optional(),
    denylist: z.array(z.string()).optional(),
    nav_start: z.number().optional()
  })
});

const priceSchema = z.object({
  symbol: z.string(),
  price: z.number().positive(),
  as_of: z.string().optional(),
  source: z.string().optional()
});

const seedCashSchema = z.object({
  portfolio_id: z.string().uuid(),
  amount: z.number(),
  reason: z.string().optional()
});

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.post('/accounts', async (req, res) => {
  const parsed = accountSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_account', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await createAccount(client, parsed.data.name, parsed.data.base_currency);
    await client.query('COMMIT');
    res.status(201).json({ account });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('account_create_failed', { error: err?.message });
    res.status(500).json({ error: 'account_create_failed' });
  } finally {
    client.release();
  }
});

app.post('/portfolios', async (req, res) => {
  const parsed = portfolioSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_portfolio', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const portfolio = await createPortfolio(client, parsed.data.account_id, parsed.data.name);
    await client.query('COMMIT');
    res.status(201).json({ portfolio });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('portfolio_create_failed', { error: err?.message });
    res.status(500).json({ error: 'portfolio_create_failed' });
  } finally {
    client.release();
  }
});

app.post('/risk/limits', async (req, res) => {
  const parsed = riskSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_limits', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const limits = await setRiskLimits(client, parsed.data.account_id, parsed.data.limits);
    await client.query('COMMIT');
    res.status(201).json({ limits });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('risk_limits_failed', { error: err?.message });
    res.status(500).json({ error: 'risk_limits_failed' });
  } finally {
    client.release();
  }
});

app.post('/pnl/daily-rollup', async (req, res) => {
  const portfolioId = req.body?.portfolio_id as string | undefined;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (portfolioId) {
      await computeAndStoreDailyPnl(client, portfolioId, genesisTs);
    } else {
      const ports = await client.query('SELECT id FROM trading.portfolios');
      for (const row of ports.rows) {
        await computeAndStoreDailyPnl(client, row.id, genesisTs);
      }
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('daily_rollup_failed', { error: err?.message });
    res.status(500).json({ error: 'daily_rollup_failed' });
  } finally {
    client.release();
  }
});

app.post('/cash/seed', async (req, res) => {
  const parsed = seedCashSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_seed', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await seedCash(client, parsed.data.portfolio_id, parsed.data.amount, parsed.data.reason || 'seed');
    await client.query('COMMIT');
    res.status(201).json({ ok: true });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('seed_cash_failed', { error: err?.message });
    res.status(500).json({ error: 'seed_cash_failed' });
  } finally {
    client.release();
  }
});

app.post('/prices', async (req, res) => {
  const parsed = priceSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_price', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await insertPriceSnapshot(client, {
      symbol: parsed.data.symbol,
      price: parsed.data.price,
      asOf: parsed.data.as_of || new Date().toISOString(),
      source: parsed.data.source
    });
    await client.query('COMMIT');
    res.status(201).json({ ok: true });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('price_insert_failed', { error: err?.message });
    res.status(500).json({ error: 'price_insert_failed' });
  } finally {
    client.release();
  }
});

app.post('/signals', async (req, res) => {
  const parsed = signalSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_signal', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const signal = await insertSignal(client, {
      portfolioId: parsed.data.portfolio_id,
      symbol: parsed.data.symbol,
      side: parsed.data.side,
      strength: parsed.data.strength,
      source: parsed.data.source,
      note: parsed.data.note
    });
    await enqueueOutbox(client, {
      aggregateType: 'signal',
      aggregateId: signal.id,
      eventType: EventTopics.trading.signalCreated,
      payload: signal
    });
    await client.query('COMMIT');
    signalCreated.inc();
    res.status(201).json({ signal });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('signal_failed', { error: err?.message });
    res.status(500).json({ error: 'signal_failed' });
  } finally {
    client.release();
  }
});

app.post('/orders', async (req, res) => {
  const parsed = orderSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_order', details: parsed.error.flatten() });
  if (parsed.data.type === 'LIMIT' && !parsed.data.limit_price) {
    return res.status(400).json({ error: 'limit_price_required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await findOrderByIdempotency(client, parsed.data.idempotency_key);
    if (existing) {
      await client.query('COMMIT');
      return res.status(200).json({ order: existing, idempotent: true });
    }

    const newOrder = await createOrder(client, {
      portfolioId: parsed.data.portfolio_id,
      accountId: parsed.data.account_id,
      symbol: parsed.data.symbol,
      side: parsed.data.side,
      type: parsed.data.type,
      quantity: parsed.data.quantity,
      limitPrice: parsed.data.limit_price,
      idempotencyKey: parsed.data.idempotency_key,
      signalId: parsed.data.signal_id
    });
    await appendOrderEvent(client, newOrder.id, 'NEW');

    const priceRef =
      parsed.data.type === 'LIMIT' ? parsed.data.limit_price || null : await getLastPrice(client, parsed.data.symbol);
    if (!priceRef) {
      await updateOrderStatus(client, newOrder.id, 'RISK_REJECTED');
      await appendOrderEvent(client, newOrder.id, 'RISK_REJECTED', 'missing_price');
      await client.query(
        'INSERT INTO trading.risk_breaches (account_id, order_id, reason, details) VALUES ($1,$2,$3,$4)',
        [parsed.data.account_id, newOrder.id, 'missing_price', JSON.stringify({ symbol: parsed.data.symbol })]
      );
      await client.query('COMMIT');
      orderRejected.inc();
      await enqueueOutbox(client, {
        aggregateType: 'order',
        aggregateId: newOrder.id,
        eventType: EventTopics.risk.breach,
        payload: { orderId: newOrder.id, reason: 'missing_price', symbol: parsed.data.symbol }
      });
      await enqueueOutbox(client, {
        aggregateType: 'order',
        aggregateId: newOrder.id,
        eventType: EventTopics.trading.orderRiskRejected,
        payload: { orderId: newOrder.id, reason: 'missing_price' }
      });
      return res.status(422).json({ error: 'missing_price' });
    }

    const riskDecision = await evaluateRisk(client, {
      accountId: parsed.data.account_id,
      portfolioId: parsed.data.portfolio_id,
      symbol: parsed.data.symbol,
      side: parsed.data.side,
      quantity: parsed.data.quantity,
      price: priceRef
    });

    if (!riskDecision.allow) {
      await updateOrderStatus(client, newOrder.id, 'RISK_REJECTED');
      await appendOrderEvent(client, newOrder.id, 'RISK_REJECTED', riskDecision.reason, riskDecision);
      await client.query(
        'INSERT INTO trading.risk_breaches (account_id, order_id, reason, details) VALUES ($1,$2,$3,$4)',
        [parsed.data.account_id, newOrder.id, riskDecision.reason || 'risk_reject', JSON.stringify(riskDecision)]
      );
      await client.query('COMMIT');
      orderRejected.inc();
      await enqueueOutbox(client, {
        aggregateType: 'order',
        aggregateId: newOrder.id,
        eventType: EventTopics.risk.breach,
        payload: { orderId: newOrder.id, decision: riskDecision }
      });
      await enqueueOutbox(client, {
        aggregateType: 'order',
        aggregateId: newOrder.id,
        eventType: EventTopics.trading.orderRiskRejected,
        payload: { orderId: newOrder.id, decision: riskDecision }
      });
      return res.status(403).json({ error: 'risk_rejected', decision: riskDecision });
    }

    await updateOrderStatus(client, newOrder.id, 'RISK_APPROVED');
    await appendOrderEvent(client, newOrder.id, 'RISK_APPROVED', undefined, riskDecision);

    await updateOrderStatus(client, newOrder.id, 'SENT');
    await appendOrderEvent(client, newOrder.id, 'SENT', undefined, { price: priceRef });

    await client.query('COMMIT');
    orderCreated.inc();

    await enqueueOutbox(client, {
      aggregateType: 'order',
      aggregateId: newOrder.id,
      eventType: EventTopics.trading.orderCreated,
      payload: { ...newOrder, price: priceRef }
    });
    await enqueueOutbox(client, {
      aggregateType: 'order',
      aggregateId: newOrder.id,
      eventType: EventTopics.trading.orderRiskApproved,
      payload: { orderId: newOrder.id, decision: riskDecision }
    });
    await enqueueOutbox(client, {
      aggregateType: 'order',
      aggregateId: newOrder.id,
      eventType: EventTopics.trading.orderSent,
      payload: { orderId: newOrder.id, symbol: newOrder.symbol, side: newOrder.side, quantity: newOrder.quantity, price: priceRef }
    });

    res.status(201).json({ order: { ...newOrder, status: 'SENT', price: priceRef }, risk: riskDecision });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('order_failed', { error: err?.message });
    res.status(500).json({ error: 'order_failed' });
  } finally {
    client.release();
  }
});

app.post('/orders/:id/cancel', async (req, res) => {
  const orderId = req.params.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await getOrder(client, orderId);
    if (!order) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'not_found' });
    }
    const currentStatus = order.order.status as OrderStatus;
    if (['COMPLETED', 'CANCELLED', 'RISK_REJECTED'].includes(currentStatus)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'not_cancellable', status: currentStatus });
    }
    await updateOrderStatus(client, orderId, 'CANCELLED');
    await appendOrderEvent(client, orderId, 'CANCELLED', 'user_cancel');
    await client.query('COMMIT');
    await enqueueOutbox(client, {
      aggregateType: 'order',
      aggregateId: orderId,
      eventType: EventTopics.trading.orderSent,
      payload: { orderId, cancelled: true }
    });
    res.json({ orderId, status: 'CANCELLED' });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('cancel_failed', { error: err?.message });
    res.status(500).json({ error: 'cancel_failed' });
  } finally {
    client.release();
  }
});

app.get('/orders/:id', async (req, res) => {
  const orderId = req.params.id;
  const client = await pool.connect();
  try {
    const data = await getOrder(client, orderId);
    if (!data) return res.status(404).json({ error: 'not_found' });
    res.json(data);
  } catch (err: any) {
    logger.error('order_fetch_failed', { error: err?.message });
    res.status(500).json({ error: 'order_fetch_failed' });
  } finally {
    client.release();
  }
});

app.get('/portfolio', async (req, res) => {
  const portfolioId = String(req.query.portfolio_id || '');
  if (!portfolioId) return res.status(400).json({ error: 'portfolio_id_required' });
  const client = await pool.connect();
  try {
    const snap = await getPortfolioSnapshot(client, portfolioId);
    res.json({ portfolio: snap });
  } catch (err: any) {
    logger.error('portfolio_fetch_failed', { error: err?.message });
    res.status(500).json({ error: 'portfolio_fetch_failed' });
  } finally {
    client.release();
  }
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

async function bootstrap() {
  if (mode !== 'http') {
    logger.error('service_error', { reason: 'invalid_mode', mode });
    process.exit(1);
  }
  logger.info('service_start', { service: serviceName, mode, port: servicePort });
  await runMigrations(pool);
  const genesis = await loadSystemGenesis(pool);
  genesisTs = genesis.ts;
  const baseline = await ensureBaselineSnapshot(pool, genesis.ts);
  logger.info('system_genesis_loaded', { ts: genesis.ts, baseline_ts: baseline.ts });
  cleanup.push(startOutboxPublisher(pool));
  const stopConsumer = await startEventConsumer();
  cleanup.push(stopConsumer);
  server = app.listen(servicePort, () => {
    logger.info('service_ready', { service: serviceName, mode, port: servicePort });
  });
}

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('service_stop', { service: serviceName, signal });
  cleanup.forEach(fn => {
    try {
      fn();
    } catch {}
  });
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