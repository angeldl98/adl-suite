import { z } from 'zod';

export const policySchema = z.object({
  id: z.string(),
  type: z.enum(['service_access', 'route_permissions', 'data_movement', 'pipeline_permissions']),
  match: z.record(z.any()),
  allow: z.array(z.string()).optional(),
  deny: z.array(z.string()).optional(),
  description: z.string().optional()
});

export type Policy = z.infer<typeof policySchema>;

export type EvaluationContext = {
  route?: string;
  role?: string;
  apiKeyRole?: string;
  service?: string;
  targetService?: string;
  pipeline?: string;
  dataTag?: string;
  action?: string;
};

export type EvaluationResult = {
  allow: boolean;
  reason: string;
  matchedPolicy?: Policy;
};
