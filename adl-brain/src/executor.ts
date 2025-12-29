import axios from 'axios';
import { z } from 'zod';
import { executorUrl } from './config';
import { TaskRow } from './db/tasks';

const client = axios.create({ baseURL: executorUrl, timeout: 8000 });

const templateSchema = z.object({
  template: z.string().min(1),
  variables: z.record(z.any()).default({})
});

export async function executeTask(task: TaskRow): Promise<any> {
  switch (task.type) {
    case 'noop':
      return { ok: true };
    case 'executor.health': {
      const res = await client.get('/health');
      return res.data;
    }
    case 'executor.template': {
      const parsed = templateSchema.safeParse(task.payload_json || {});
      if (!parsed.success) {
        throw new Error('invalid_payload');
      }
      const res = await client.post('/executor/apply-template', parsed.data);
      return res.data;
    }
    default:
      throw new Error('unsupported_task_type');
  }
}

