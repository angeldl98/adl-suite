import { Pool } from 'pg';
import { updateState, getState } from './store';

export async function refineRules(pool: Pool) {
  const client = await pool.connect();
  try {
    const res = await client.query(
      `SELECT signal_reason, expectancy, win_rate, trades
       FROM trading.performance_by_signal
       WHERE bucket_date = CURRENT_DATE`
    );
    const disabled = (await getState(client, 'disabled_signals')) || [];
    let changed = false;
    for (const row of res.rows) {
      if (Number(row.trades || 0) < 5) continue;
      if (Number(row.expectancy || 0) < 0 && !disabled.includes(row.signal_reason)) {
        disabled.push(row.signal_reason);
        changed = true;
      }
    }
    if (changed) {
      await updateState(client, 'disabled_signals', disabled);
    }
    return disabled;
  } finally {
    client.release();
  }
}

