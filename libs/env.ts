import 'dotenv/config';

export function getEnv(name: string, def?: string): string {
  const val = process.env[name] ?? def;
  if (val === undefined) throw new Error(`Missing env ${name}`);
  return val;
}
