import { PoolClient } from 'pg';
import { publishEvent } from '../lib/eventbus';
import { EventTopics } from '@adl/trading-contracts';
import logger from '../utils/logger';
import { fetchAlpacaSnapshot } from './alpaca';

type Snapshot = {
  cash: number;
  positions: Record<string, number>;
  orders: Record<string, string>;
};

async function fetchLocalSnapshot(client: PoolClient, portfolioId: string): Promise<Snapshot> {
  const cashRes = await client.query('SELECT COALESCE(SUM(amount),0) AS cash FROM trading.cash_ledger WHERE portfolio_id=$1', [portfolioId]);
  const posRes = await client.query('SELECT symbol, quantity FROM trading.positions WHERE portfolio_id=$1', [portfolioId]);
  const orderRes = await client.query('SELECT id, status FROM trading.orders WHERE portfolio_id=$1', [portfolioId]);
  const positions: Record<string, number> = {};
  for (const row of posRes.rows) positions[row.symbol] = Number(row.quantity);
  const orders: Record<string, string> = {};
  for (const row of orderRes.rows) orders[row.id] = row.status;
  return {
    cash: Number(cashRes.rows[0].cash || 0),
    positions,
    orders
  };
}

async function fetchBrokerSnapshotSim(client: PoolClient, portfolioId: string, injectMismatch = false): Promise<Snapshot> {
  const snap = await fetchLocalSnapshot(client, portfolioId);
  if (injectMismatch) {
    snap.cash = snap.cash + 1; // deliberate drift for testing
  }
  return snap;
}

async function fetchBrokerSnapshotAlpaca(_client: PoolClient): Promise<Snapshot> {
  const alp = await fetchAlpacaSnapshot();
  return {
    cash: alp.cash,
    positions: alp.positions,
    orders: {}
  };
}

function diffSnapshots(portfolioId: string, local: Snapshot, broker: Snapshot) {
  const mismatches: { type: string; payload: any }[] = [];
  if (Math.round(local.cash * 100) !== Math.round(broker.cash * 100)) {
    mismatches.push({
      type: EventTopics.reconcile.cashMismatch,
      payload: { portfolioId, local: local.cash, broker: broker.cash }
    });
  }
  const symbols = new Set([...Object.keys(local.positions), ...Object.keys(broker.positions)]);
  for (const sym of symbols) {
    const l = local.positions[sym] || 0;
    const b = broker.positions[sym] || 0;
    if (Math.round(l * 1000000) !== Math.round(b * 1000000)) {
      mismatches.push({
        type: EventTopics.reconcile.positionMismatch,
        payload: { portfolioId, symbol: sym, local: l, broker: b }
      });
    }
  }
  const orderIds = new Set([...Object.keys(local.orders), ...Object.keys(broker.orders)]);
  for (const oid of orderIds) {
    const l = local.orders[oid];
    const b = broker.orders[oid];
    if (l && b && l !== b) {
      mismatches.push({
        type: EventTopics.reconcile.orderMismatch,
        payload: { portfolioId, orderId: oid, localStatus: l, brokerStatus: b }
      });
    }
  }
  return mismatches;
}

export async function runReconciliation(client: PoolClient, portfolioId: string, injectMismatch = false) {
  const local = await fetchLocalSnapshot(client, portfolioId);
  const source = process.env.RECON_BROKER || 'alpaca';
  const broker =
    source === 'alpaca'
      ? await fetchBrokerSnapshotAlpaca(client)
      : await fetchBrokerSnapshotSim(client, portfolioId, injectMismatch);
  const mismatches = diffSnapshots(portfolioId, local, broker);

  for (const mismatch of mismatches) {
    await client.query(
      'INSERT INTO trading.reconcile_mismatches (type, payload_json) VALUES ($1,$2)',
      [mismatch.type, JSON.stringify(mismatch.payload)]
    );
    try {
      await publishEvent(mismatch.type, mismatch.type, mismatch.payload, { correlationId: portfolioId });
    } catch (err: any) {
      logger.warn('reconcile_event_failed', { error: err?.message, type: mismatch.type });
    }
  }

  return mismatches;
}

