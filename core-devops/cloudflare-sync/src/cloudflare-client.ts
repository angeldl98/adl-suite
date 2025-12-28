import axios, { AxiosInstance } from 'axios';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

const apiToken = process.env.CF_API_TOKEN;
const accountId = process.env.CF_ACCOUNT_ID;
const zoneName = process.env.CF_ZONE_NAME;

if (!apiToken || !accountId || !zoneName) {
  // Fail fast but do not leak values
  throw new Error('Cloudflare credentials are not fully set in environment');
}

const client: AxiosInstance = axios.create({
  baseURL: 'https://api.cloudflare.com/client/v4',
  headers: {
    Authorization: `Bearer ${apiToken}`,
    'Content-Type': 'application/json'
  },
  timeout: 10000
});

export async function getZoneIdByName(): Promise<string> {
  const resp = await client.get('/zones', { params: { name: zoneName } });
  const zones = resp.data?.result || [];
  const zone = zones.find((z: { name: string }) => z.name === zoneName);
  if (!zone) {
    throw new Error('Zone not found for provided CF_ZONE_NAME');
  }
  return zone.id;
}

export async function listRecords(): Promise<any[]> {
  const zoneId = await getZoneIdByName();
  const resp = await client.get(`/zones/${zoneId}/dns_records`);
  return resp.data?.result || [];
}

export interface UpsertResult {
  id: string;
  name: string;
  content: string;
  proxied?: boolean;
}

export async function upsertARecord(name: string, ip: string, proxied: boolean): Promise<UpsertResult> {
  const zoneId = await getZoneIdByName();
  const existing = await listRecords();
  const match = existing.find((r: any) => r.type === 'A' && r.name === name);

  if (match) {
    if (match.content === ip && match.proxied === proxied) {
      return { id: match.id, name: match.name, content: match.content, proxied: match.proxied };
    }
    const updateResp = await client.put(`/zones/${zoneId}/dns_records/${match.id}`, {
      type: 'A', name, content: ip, proxied
    });
    return updateResp.data?.result;
  }

  const createResp = await client.post(`/zones/${zoneId}/dns_records`, {
    type: 'A', name, content: ip, proxied
  });
  return createResp.data?.result;
}
