import { createHttpClient } from '../libs/http-client';
const policyClient = createHttpClient('http://core-policy:4210', 5000);

export async function checkPolicy(route: string, role: string, service: string, targetService?: string, topic?: string) {
  try {
    const ctx = { route, role, service, targetService, pipeline: topic, apiKeyRole: role } as any;
    const resp = await policyClient.post('/policy/evaluate', { context: ctx });
    return resp.data?.allow !== false;
  } catch (err) {
    return true; // fail-open to avoid blocking if policy is down
  }
}
