import { PoolClient } from 'pg';

export async function enqueueOutbox(
  client: PoolClient,
  params: { aggregateType: string; aggregateId: string; eventType: string; payload: any }
) {
  await client.query(
    `INSERT INTO trading.outbox_events (aggregate_type, aggregate_id, event_type, payload_json, status)
     VALUES ($1,$2,$3,$4,'pending')`,
    [params.aggregateType, params.aggregateId, params.eventType, JSON.stringify(params.payload)]
  );
}

