import { Router } from 'express';
import { redis } from '../redis';
import { buildEvent } from '../eventModel';
import { publishedTotal, consumedTotal, dlqTotal, publishDuration } from '../metrics';
import { v4 as uuid } from 'uuid';
import { createLogger } from '../../libs/logging';
import { checkPolicy } from '../policy';
import fs from 'fs-extra';
import path from 'path';

const router = Router();
const logger = createLogger('core-eventbus');
const DIAG_FILE = '/opt/adl-suite/diagnostics/eventbus-status.json';

async function updateDiag(data: any) {
  try {
    await fs.ensureDir(path.dirname(DIAG_FILE));
    await fs.writeJson(DIAG_FILE, data, { spaces: 2 });
  } catch (err: any) {
    logger.warn('diag_write_failed', { error: err?.message });
  }
}

router.post('/event/publish', async (req, res) => {
  const start = Date.now();
  const { topic, type, payload, meta, source } = req.body || {};
  if (!topic || !type || !source) return res.status(400).json({ error: 'invalid_event' });
  const allowed = await checkPolicy('/event/publish', (req.headers['x-role'] as string) || 'service', source, 'core-eventbus', topic);
  if (!allowed) return res.status(403).json({ error: 'policy_denied' });
  const event = buildEvent({ topic, type, payload, source, meta });
  try {
    const streamId = await redis.xadd(topic, '*', 'event', JSON.stringify(event));
    publishedTotal.inc();
    publishDuration.observe((Date.now() - start) / 1000);
    res.json({ id: event.id, streamId, topic });
  } catch (err: any) {
    logger.error('publish_failed', { error: err?.message });
    res.status(500).json({ error: 'publish_failed', message: err?.message });
  }
});

router.post('/event/subscribe', async (req, res) => {
  const { service, group, topics } = req.body || {};
  if (!service || !group || !Array.isArray(topics) || topics.length === 0) return res.status(400).json({ error: 'invalid_subscription' });
  try {
    for (const topic of topics) {
      try {
        await redis.xgroup('CREATE', topic, group, '0', 'MKSTREAM');
      } catch (err: any) {
        if (!String(err?.message).includes('BUSYGROUP')) throw err;
      }
    }
    await updateDiag({ service, group, topics });
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('subscribe_failed', { error: err?.message });
    res.status(500).json({ error: 'subscribe_failed', message: err?.message });
  }
});

router.post('/event/poll', async (req, res) => {
  const { service, group, topics, count = 10, blockMs = 1000 } = req.body || {};
  if (!service || !group || !Array.isArray(topics) || topics.length === 0) return res.status(400).json({ error: 'invalid_poll' });
  try {
    const streams: string[] = [];
    topics.forEach(t => { streams.push(t); streams.push('>'); });
    const data = await redis.xreadgroup('GROUP', group, service, 'COUNT', count, 'BLOCK', blockMs, 'STREAMS', ...streams) as any;
    const events: any[] = [];
    if (Array.isArray(data)) {
      for (const item of data) {
        const stream = item[0];
        const entries = item[1];
        if (!Array.isArray(entries)) continue;
        for (const entry of entries) {
          const id = entry[0];
          const fields = entry[1];
          const eventStr = fields[1] || fields[0];
          try {
            const evt = JSON.parse(eventStr);
            events.push({ stream, id, event: evt });
          } catch {}
        }
      }
    }
    consumedTotal.inc(events.length);
    res.json({ events });
  } catch (err: any) {
    logger.error('poll_failed', { error: err?.message });
    res.status(500).json({ error: 'poll_failed', message: err?.message });
  }
});

router.post('/event/ack', async (req, res) => {
  const { topic, group, id, moveToDlq, reason } = req.body || {};
  if (!topic || !group || !id) return res.status(400).json({ error: 'invalid_ack' });
  try {
    await redis.xack(topic, group, id);
    if (moveToDlq) {
      dlqTotal.inc();
      const dlqTopic = `${topic}.dlq`;
      const payload = { id, reason: reason || 'unknown', ts: new Date().toISOString() };
      await redis.xadd(dlqTopic, '*', 'event', JSON.stringify(payload));
    }
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('ack_failed', { error: err?.message });
    res.status(500).json({ error: 'ack_failed', message: err?.message });
  }
});

router.post('/event/replay', async (req, res) => {
  const { topic, start = '-', end = '+', count = 20 } = req.body || {};
  if (!topic) return res.status(400).json({ error: 'invalid_replay' });
  try {
    const entries = await redis.xrange(topic, start, end, 'COUNT', count);
    const events = entries.map(([id, fields]) => {
      const evt = JSON.parse(fields[1] || fields[0]);
      return { id, event: evt };
    });
    res.json({ events });
  } catch (err: any) {
    logger.error('replay_failed', { error: err?.message });
    res.status(500).json({ error: 'replay_failed', message: err?.message });
  }
});

router.get('/event/dlq/:topic', async (req, res) => {
  const topic = req.params.topic;
  try {
    const entries = await redis.xrange(`${topic}.dlq`, '-', '+', 'COUNT', 50);
    const events = entries.map(([id, fields]) => {
      try { return { id, event: JSON.parse(fields[1] || fields[0]) }; } catch { return { id, raw: fields }; }
    });
    res.json({ events });
  } catch (err: any) {
    res.status(500).json({ error: 'dlq_read_failed', message: err?.message });
  }
});

export default router;
