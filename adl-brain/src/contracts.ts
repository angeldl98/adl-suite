import { z } from 'zod';
import axios from 'axios';
import { executorUrl } from './config';

export type TaskType = 'noop' | 'executor.health' | 'executor.template';

type Contract<TPayload, TResult> = {
  payloadSchema: z.ZodType<TPayload>;
  resultSchema: z.ZodType<TResult>;
  timeoutMs: number;
  execute: (payload: TPayload) => Promise<TResult>;
};

const executorClient = axios.create({ baseURL: executorUrl, timeout: 8000 });

const noopResultSchema = z.object({ ok: z.literal(true) }).strict();
const noopContract: Contract<Record<string, never>, z.infer<typeof noopResultSchema>> = {
  payloadSchema: z.object({}).strict(),
  resultSchema: noopResultSchema,
  timeoutMs: Number(process.env.BRAIN_TASK_TIMEOUT_MS || 10000),
  async execute() {
    return { ok: true };
  }
};

const executorHealthContract: Contract<Record<string, never>, any> = {
  payloadSchema: z.object({}).strict(),
  resultSchema: z.any(),
  timeoutMs: Number(process.env.BRAIN_TASK_TIMEOUT_MS || 10000),
  async execute() {
    const res = await executorClient.get('/health');
    return res.data;
  }
};

const templateSchema = z.object({
  template: z.string().min(1),
  variables: z.record(z.any()).default({})
});

type TemplatePayload = z.infer<typeof templateSchema>;

const templateResultSchema = z.object({ rendered: z.string() }).strict();
const executorTemplateContract: Contract<TemplatePayload, z.infer<typeof templateResultSchema>> = {
  payloadSchema: templateSchema,
  resultSchema: templateResultSchema,
  timeoutMs: Number(process.env.BRAIN_TASK_TIMEOUT_MS || 10000),
  async execute(payload) {
    const res = await executorClient.post('/executor/apply-template', payload);
    return res.data;
  }
};

export const contracts: Record<TaskType, Contract<any, any>> = {
  noop: noopContract,
  'executor.health': executorHealthContract,
  'executor.template': executorTemplateContract
};

export function getContract(type: string) {
  return contracts[type as TaskType];
}

