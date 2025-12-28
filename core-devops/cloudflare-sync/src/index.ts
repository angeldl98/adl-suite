import path from 'path';
import dotenv from 'dotenv';
import { bootstrapDns } from './dns-bootstrap';
import { updateEnvDomains } from './env-updater';
import { updateCaddy, reloadCaddy } from './caddy-updater';
import { sslCheck } from './ssl-check';

function loadEnvIfNeeded() {
  const envPath = '/opt/adl-suite/.env.cloudflare';
  dotenv.config({ path: envPath });
}

async function main() {
  loadEnvIfNeeded();

  const primary = process.env.CF_PRIMARY_DOMAIN;
  const dashboard = process.env.CF_DASHBOARD_DOMAIN;
  const apiDomain = process.env.CF_API_DOMAIN;

  if (!primary || !dashboard || !apiDomain) {
    throw new Error('Domain env vars missing (CF_PRIMARY_DOMAIN/CF_DASHBOARD_DOMAIN/CF_API_DOMAIN)');
  }

  await bootstrapDns();
  updateEnvDomains(primary, dashboard, apiDomain);
  updateCaddy(primary, dashboard, apiDomain);
  reloadCaddy();
  await sslCheck([primary, dashboard, apiDomain]);

  console.log('Cloudflare DNS + Caddy sync completed');
}

main().catch((err) => {
  console.error('Cloudflare sync failed:', err.message || err);
  process.exit(1);
});
