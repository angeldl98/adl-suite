import fs from 'fs';

const ENV_PATH = '/opt/adl-suite/.env';

function applyKey(content: string, key: string, value: string): string {
  const lines = content.split(/\n/);
  let updated = false;
  const result = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      updated = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!updated) result.push(`${key}=${value}`);
  return result.filter((l) => l !== '').join('\n') + '\n';
}

export function updateEnvDomains(primary: string, dashboard: string, apiDomain: string): void {
  const current = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf-8') : '';
  const next = [
    ['ADL_PRIMARY_DOMAIN', primary],
    ['ADL_DASHBOARD_DOMAIN', dashboard],
    ['ADL_API_DOMAIN', apiDomain]
  ].reduce((acc, [k, v]) => applyKey(acc, k, v), current);
  fs.writeFileSync(ENV_PATH, next, { encoding: 'utf-8' });
}
