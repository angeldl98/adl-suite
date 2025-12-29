import os from 'os';
import { createLogger } from '../libs/logging';
import { baseBackoffMs, maxAttempts, maxBackoffMs, serviceName } from './config';
import { dlqTask, leaseNextTask, retryTask, completeTask, TaskRow, countDlq } from './db/tasks';
import { getContract } from './contracts';
import { recordDlq, recordDone, recordRetry, setDlqGauge } from './metrics';

const logger = createLogger(serviceName);
const workerId = `${os.hostname()}-${process.pid}`;
const concurrency = Number(process.env.BRAIN_WORKER_CONCURRENCY || 2);
const defaultTimeoutMs = Number(process.env.BRAIN_TASK_TIMEOUT_MS || 10000);

function toErrorJson(err: any) {
  return {
    message: err?.message || 'error',
    stack: err?.stack,
    code: err?.code
  };
}

function computeBackoff(attempt: number) {
  const delay = baseBackoffMs * Math.pow(2, Math.max(0, attempt - 1));
  return Math.min(delay, maxBackoffMs);
}

function sleep(ms: number) {
  return new Promise(res => setTimeout(res, ms));
}

async function executeWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number) {
  let timer: NodeJS.Timeout;
  return Promise.race<T>([
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('task_timeout')), timeoutMs);
    }),
    fn()
  ]).finally(() => clearTimeout(timer!));
}

async function processOnce() {
  const task = await leaseNextTask(workerId);
  if (!task) return false;

  const contract = getContract(task.type);
  if (!contract) {
    await dlqTask(task, { message: 'unknown_task_type' });
    recordDlq(task.type);
    const dlqCount = await countDlq();
    setDlqGauge(dlqCount);
    logger.error('task_unknown_type', { taskId: task.id, type: task.type });
    return true;
  }

  const started = Date.now();

  try {
    const parsedPayload = contract.payloadSchema.parse(task.payload_json || {});
    const result = await executeWithTimeout(() => contract.execute(parsedPayload), contract.timeoutMs || defaultTimeoutMs);
    const parsedResult = contract.resultSchema.parse(result);
    await completeTask(task.id, parsedResult);
    const duration = (Date.now() - started) / 1000;
    recordDone(task.type, duration);
    logger.info('task_completed', { taskId: task.id, type: task.type, status: 'DONE', durationSec: duration });
  } catch (err: any) {
    const attempts = task.attempts; // attempts already incremented on lease
    if (attempts >= maxAttempts) {
      await dlqTask(task, toErrorJson(err));
      recordDlq(task.type);
      const dlqCount = await countDlq();
      setDlqGauge(dlqCount);
      logger.error('task_dlq', { taskId: task.id, type: task.type, attempts, error: err?.message });
    } else {
      const backoff = computeBackoff(attempts);
      const nextRunAt = new Date(Date.now() + backoff);
      await retryTask(task, toErrorJson(err), nextRunAt);
      recordRetry(task.type);
      logger.warn('task_retry', { taskId: task.id, type: task.type, attempts, backoffMs: backoff, error: err?.message });
    }
  }
  return true;
}

export async function runWorkerLoop() {
  const initialDlq = await countDlq();
  setDlqGauge(initialDlq);
  logger.info('worker_started', { workerId, maxAttempts, baseBackoffMs, concurrency });
  const slots: Promise<void>[] = [];

  const spawn = async () => {
    while (true) {
      const didWork = await processOnce().catch(err => {
        logger.error('worker_iteration_error', { error: err?.message });
        return false;
      });
      if (!didWork) await sleep(200);
    }
  };

  for (let i = 0; i < concurrency; i++) {
    slots.push(spawn());
  }

  await Promise.all(slots);
}

