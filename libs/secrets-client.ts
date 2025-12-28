import axios from 'axios';

export function createSecretsClient(baseURL = process.env.SECRETS_URL || 'http://core-secrets:4202') {
  const client = axios.create({ baseURL, timeout: 5000 });
  return {
    async get(key: string) {
      const res = await client.post('/get', { key });
      return res.data?.value;
    },
    async set(key: string, value: string) {
      await client.post('/set', { key, value });
    },
    async list() {
      const res = await client.get('/list');
      return res.data?.keys || [];
    }
  };
}
