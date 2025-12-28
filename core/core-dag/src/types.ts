import { z } from 'zod';

export const dagNodeSchema = z.object({
  id: z.string(),
  type: z.enum(['extractor','transformer','loader','agent-call','decision-node','notifier']),
  service: z.string(),
  endpoint: z.string(),
  next: z.array(z.string()),
  retries: z.number().min(0).max(5).optional(),
  backoffMs: z.number().min(50).max(30000).optional(),
  method: z.enum(['GET','POST']).optional()
});

export const dagSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  nodes: z.array(dagNodeSchema).min(1),
  triggers: z.object({
    on_schedule: z.boolean().optional(),
    on_event: z.boolean().optional()
  }).optional()
});

export type Dag = z.infer<typeof dagSchema>;
export type DagNode = z.infer<typeof dagNodeSchema>;

export type NodeStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';

export type DagRunRecord = {
  runId: string;
  dagId: string;
  startedAt: number;
  endedAt?: number;
  status: 'running' | 'success' | 'failed' | 'partial';
  nodes: Record<string, { status: NodeStatus; attempts: number; durationMs?: number; error?: string }>;
  source?: string;
};
