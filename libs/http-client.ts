import axios, { AxiosInstance } from 'axios';
import { withRetry } from './retry';

export function createHttpClient(baseURL: string, defaultTimeoutMs = 8000): AxiosInstance {
  const client = axios.create({ baseURL, timeout: defaultTimeoutMs });
  client.interceptors.response.use(
    res => res,
    async error => {
      if (error.response && error.response.status >= 500) {
        await withRetry(async () => Promise.resolve(), { retries: 0 });
      }
      return Promise.reject(error);
    }
  );
  return client;
}
