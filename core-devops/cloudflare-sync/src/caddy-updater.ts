import fs from 'fs';
import { execSync } from 'child_process';

const CADDY_PATH = '/opt/adl-suite/Caddyfile';

function replaceDomain(content: string, placeholder: RegExp | string, value: string): string {
  return content.replace(placeholder, value);
}

export function updateCaddy(primary: string, dashboard: string, apiDomain: string): void {
  if (!fs.existsSync(CADDY_PATH)) {
    throw new Error('Caddyfile not found at expected path');
  }
  let caddy = fs.readFileSync(CADDY_PATH, 'utf-8');

  const replacements: Array<[RegExp | string, string]> = [
    [/PRIMARY_DOMAIN/g, primary],
    [/DASHBOARD_DOMAIN/g, dashboard],
    [/API_DOMAIN/g, apiDomain],
    [/dashboard\.example\.com/g, dashboard],
    [/api\.example\.com/g, apiDomain]
  ];

  for (const [pattern, value] of replacements) {
    caddy = replaceDomain(caddy, pattern, value);
  }

  fs.writeFileSync(CADDY_PATH, caddy, { encoding: 'utf-8' });
}

export function reloadCaddy(): void {
  try {
    execSync('docker compose up -d caddy', { stdio: 'inherit', cwd: '/opt/adl-suite' });
  } catch (err) {
    throw new Error('Failed to reload Caddy');
  }
}
