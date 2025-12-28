import axios, { AxiosInstance } from 'axios';
import logger from '../utils/logger';

export type AlpacaClient = {
  rest: AxiosInstance;
  mode: 'paper';
  baseUrl: string;
};

export function createAlpacaClient(): AlpacaClient {
  const key = process.env.ALPACA_KEY_ID;
  const secret = process.env.ALPACA_SECRET_KEY;
  const rawBase = process.env.ALPACA_BASE_URL;
  const mode = process.env.BROKER_MODE || 'paper';

  const missing = [];
  if (!key) missing.push('ALPACA_KEY_ID');
  if (!secret) missing.push('ALPACA_SECRET_KEY');
  if (!rawBase) missing.push('ALPACA_BASE_URL');
  if (!process.env.BROKER_MODE) missing.push('BROKER_MODE');

  if (missing.length > 0) {
    logger.error('alpaca_env_missing', { missing });
    process.exit(1);
  }

  if (mode !== 'paper') {
    logger.error('alpaca_mode_invalid', { mode });
    process.exit(1);
  }

  const normalized = rawBase!.replace(/\/+$/, '');
  const apiBase = normalized.endsWith('/v2') ? normalized : `${normalized}/v2`;

  const rest = axios.create({
    baseURL: apiBase,
    timeout: 5000,
    headers: {
      'APCA-API-KEY-ID': key,
      'APCA-API-SECRET-KEY': secret
    }
  });

  logger.info('alpaca_client_initialized', { broker: 'alpaca', mode, base_url: apiBase });
  return { rest, mode: 'paper', baseUrl: apiBase };
}

