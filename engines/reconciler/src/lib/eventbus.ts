import axios from 'axios';

const BASE = process.env.EVENTBUS_URL || 'http://core-eventbus:4212';
const client = axios.create({ baseURL: BASE, timeout: 5000 });

export async function publishEvent(topic: string, type: string, payload: any, meta?: any, source = 'reconciler') {
  const res = await client.post('/event/publish', { topic, type, payload, meta, source });
  return res.data;
}

