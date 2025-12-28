import { z } from 'zod';

export const stepSchema = z.object({
  id: z.string(),
  action: z.string(),
  inputFrom: z.string().optional(),
  parallelWith: z.array(z.string()).optional(),
  service: z.string().optional(),
  serviceUrl: z.string().optional(),
  endpoint: z.string().optional(),
  method: z.string().optional(),
  params: z.any().optional(),
  agent: z.string().optional(),
  dagId: z.string().optional(),
  pipeline: z.string().optional(),
  target: z.string().optional(),
  payloadFrom: z.string().optional(),
  topic: z.string().optional(),
  cron: z.string().optional(),
  code: z.string().optional(),
  timeoutMs: z.number().optional(),
  context: z.record(z.any()).optional(),
  transform: z.record(z.any()).optional()
});

export const scriptSchema = z.object({
  version: z.string().default('1.0'),
  name: z.string(),
  description: z.string().optional(),
  steps: z.array(stepSchema).nonempty(),
  metadata: z.record(z.any()).optional()
});

export type Script = z.infer<typeof scriptSchema>;
export type ScriptStep = z.infer<typeof stepSchema>;

export function validateScript(payload: any) {
  return scriptSchema.safeParse(payload);
}

