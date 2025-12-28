import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { v4 as uuid } from 'uuid';
import logger from './utils/logger';
import { metricsEndpoint, client, registry } from './lib/metrics';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { pool } from './db/pool';
import { ackEvent, pollEvents, publishEvent, subscribeToTopics } from './lib/eventbus';
import { EventTopics, OrderStatus } from '@adl/trading-contracts';
import {
  appendOrderEvent,
  getLastPrice,
  getOrder,
  insertFill,
  snapshotPortfolio,
  updateOrderStatus,
  updatePositionAndCash
} from './services/tradingOps';

const serviceName = 'broker-sim';
const servicePort = Number(process.env.PORT) || 4314;
const consumerGroup = 'broker-sim';

const fillsCounter = new client.Counter({
  name: 'broker_sim_fills_total',
  help: 'Fills generados por el broker simulado'
});
registry.registerMetric(fillsCounter);

const app = express();
app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));
app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);
app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

async function processOrderSent(event: any) {
  const payload = event?.event?.payload || {};
  const orderId = payload.orderId || payload.id;
  if (!orderId) return;
  const clientConn = await pool.connect();
  try {
    await clientConn.query('BEGIN');
    const order = await getOrder(clientConn, orderId);
    if (!order) {
      await clientConn.query('ROLLBACK');
      return;
    }
    const status = order.status as OrderStatus;
    if (['COMPLETED', 'CANCELLED', 'RISK_REJECTED'].includes(status)) {
      await clientConn.query('ROLLBACK');
      return;
    }

    const existingFill = await clientConn.query('SELECT 1 FROM trading.fills WHERE order_id=$1 AND broker_event_id=$2', [
      orderId,
      event.event.id
    ]);
    if (existingFill.rowCount > 0) {
      await clientConn.query('ROLLBACK');
      return;
    }

    await updateOrderStatus(clientConn, orderId, 'ACK');
    await appendOrderEvent(clientConn, orderId, 'ACK', undefined, { streamId: event.id });

    const price =
      payload.price ??
      (payload.symbol ? await getLastPrice(clientConn, payload.symbol) : null) ??
      (payload.limitPrice ?? null);
    if (!price) {
      await updateOrderStatus(clientConn, orderId, 'CANCELLED');
      await appendOrderEvent(clientConn, orderId, 'CANCELLED', 'no_price_for_fill');
      await clientConn.query('COMMIT');
      return;
    }

    const fillQty = payload.quantity ?? Number(order.quantity);
    const fee = fillQty * price * 0.001; // simple fee model 10 bps
    const fillRow = await insertFill(clientConn, {
      orderId,
      symbol: payload.symbol || order.symbol,
      side: payload.side || order.side,
      quantity: fillQty,
      price,
      fee,
      slippage: payload.slippage || 0,
      venue: 'broker-sim',
      brokerEventId: event.event.id
    });

    if (fillRow) {
      await updatePositionAndCash(clientConn, {
        portfolioId: order.portfolio_id,
        symbol: payload.symbol || order.symbol,
        side: payload.side || order.side,
        quantity: fillQty,
        price,
        orderId,
        fee
      });
    }

    await updateOrderStatus(clientConn, orderId, 'FILLED');
    await appendOrderEvent(clientConn, orderId, 'FILLED', undefined, { price, quantity: fillQty });
    await updateOrderStatus(clientConn, orderId, 'COMPLETED');
    await appendOrderEvent(clientConn, orderId, 'COMPLETED');
    await clientConn.query('COMMIT');

    fillsCounter.inc();

    await publishEvent(
      EventTopics.trading.orderAck,
      'ORDER_ACK',
      { orderId, streamId: event.id },
      { correlationId: event.event.meta?.correlationId || uuid() },
      serviceName
    );
    await publishEvent(
      EventTopics.trading.orderFill,
      'ORDER_FILL',
      { orderId, price, quantity: fillQty },
      { correlationId: event.event.meta?.correlationId || uuid() },
      serviceName
    );
    const portfolio = await snapshotPortfolio(clientConn, order.portfolio_id);
    await publishEvent(
      EventTopics.portfolio.positionUpdated,
      'PORTFOLIO_POSITION_UPDATED',
      { portfolioId: order.portfolio_id, positions: portfolio.positions },
      { correlationId: event.event.meta?.correlationId || uuid() },
      serviceName
    );
    await publishEvent(
      EventTopics.portfolio.equityUpdated,
      'PORTFOLIO_EQUITY_UPDATED',
      { portfolioId: order.portfolio_id, nav: portfolio.nav, cash: portfolio.cash },
      { correlationId: event.event.meta?.correlationId || uuid() },
      serviceName
    );
  } catch (err: any) {
    await clientConn.query('ROLLBACK');
    logger.error('broker_sim_error', { error: err?.message });
  } finally {
    clientConn.release();
  }
}

async function pollLoop() {
  try {
    const events = await pollEvents(serviceName, consumerGroup, [EventTopics.trading.orderSent], { count: 10, blockMs: 500 });
    for (const evt of events) {
      await processOrderSent(evt);
      await ackEvent(evt.stream, consumerGroup, evt.id);
    }
  } catch (err: any) {
    logger.error('poll_failed', { error: err?.message });
  } finally {
    setTimeout(pollLoop, 500);
  }
}

async function bootstrap() {
  await subscribeToTopics(serviceName, consumerGroup, [EventTopics.trading.orderSent]);
  pollLoop();
  app.listen(servicePort, () => logger.info(`${serviceName} listening on ${servicePort}`));
}

bootstrap().catch(err => {
  logger.error('bootstrap_failed', { error: err?.message });
  process.exit(1);
});

