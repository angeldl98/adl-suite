import axios from 'axios';
import logger from '../utils/logger';

type AlpacaClient = {
  rest: ReturnType<typeof axios.create>;
};

export function createAlpacaClient(): AlpacaClient {
  const key = process.env.ALPACA_KEY_ID;
  const secret = process.env.ALPACA_SECRET_KEY;
  const baseUrl = process.env.ALPACA_BASE_URL;

  const missing = [];
  if (!key) missing.push('ALPACA_KEY_ID');
  if (!secret) missing.push('ALPACA_SECRET_KEY');
  if (!baseUrl) missing.push('ALPACA_BASE_URL');
  if (missing.length > 0) {
    logger.error('alpaca_env_missing', { missing });
    process.exit(1);
  }

  const rest = axios.create({
    baseURL: baseUrl,
    timeout: 5000,
    headers: {
      'APCA-API-KEY-ID': key,
      'APCA-API-SECRET-KEY': secret
    }
  });

  return { rest };
}

export async function fetchAlpacaSnapshot() {
  const client = createAlpacaClient();
  const account = await client.rest.get('/account');
  const positions = await client.rest.get('/positions');
  const fills = await client.rest.get('/account/activities', { params: { activity_types: 'FILL', direction: 'desc', page_size: 100 } });

  const posMap: Record<string, number> = {};
  for (const p of positions.data || []) {
    posMap[p.symbol] = Number(p.qty);
  }
  const cash = Number(account.data?.cash || 0);
  return {
    cash,
    positions: posMap,
    fills: fills.data || []
  };
}

