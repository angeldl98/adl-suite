import { execSync } from 'child_process';
import { upsertARecord } from './cloudflare-client';

function detectServerIp(): string {
  if (process.env.SERVER_PUBLIC_IP) return process.env.SERVER_PUBLIC_IP;
  try {
    const out = execSync("hostname -I | awk '{print $1}'", { encoding: 'utf-8' }).trim();
    if (out) return out.split(/\s+/)[0];
  } catch (_) {
    // fallback below
  }
  throw new Error('Unable to detect server IP; set SERVER_PUBLIC_IP');
}

export async function bootstrapDns(): Promise<void> {
  const primary = process.env.CF_PRIMARY_DOMAIN;
  const dashboard = process.env.CF_DASHBOARD_DOMAIN;
  const apiDomain = process.env.CF_API_DOMAIN;

  const ip = detectServerIp();
  const domains = [primary, dashboard, apiDomain].filter(Boolean) as string[];
  for (const domain of domains) {
    await upsertARecord(domain, ip, true);
    console.log(`DNS ensured for ${domain}`);
  }
}
