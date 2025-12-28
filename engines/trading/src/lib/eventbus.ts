import axios from 'axios';

const BASE = process.env.EVENTBUS_URL || 'http://core-eventbus:4212';
const client = axios.create({ baseURL: BASE, timeout: 5000 });

export async function publishEvent(topic: string, type: string, payload: any, meta?: any, source = 'engine-trading') {
  const res = await client.post('/event/publish', { topic, type, payload, meta, source });
  return res.data;
}

export async function subscribeToTopics(service: string, group: string, topics: string[]) {
  const res = await client.post('/event/subscribe', { service, group, topics });
  return res.data;
}

export async function pollEvents(service: string, group: string, topics: string[], options?: { count?: number; blockMs?: number }) {
  const res = await client.post('/event/poll', { service, group, topics, ...options });
  return res.data?.events || [];
}

export async function ackEvent(topic: string, group: string, id: string, moveToDlq = false, reason?: string) {
  const res = await client.post('/event/ack', { topic, group, id, moveToDlq, reason });
  return res.data;
}

