import { Client } from 'pg';
import { createClient } from 'redis';

type Check = { step: string; ok: boolean; detail?: string };

async function checkHttp(name: string, url: string): Promise<Check> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`status_${res.status}`);
    return { step: name, ok: true };
  } catch (err: any) {
    return { step: name, ok: false, detail: err?.message };
  }
}

async function checkPostgres(): Promise<Check> {
  const client = new Client({ connectionString: 'postgres://adl:adlpass@adl-postgres:5432/adl_core' });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return { step: 'postgres', ok: true };
  } catch (err: any) {
    return { step: 'postgres', ok: false, detail: err?.message };
  } finally {
    await client.end().catch(() => {});
  }
}

async function checkRedis(): Promise<Check> {
  const client = createClient({ url: 'redis://:adlredispass@adl-redis:6379' });
  try {
    await client.connect();
    await client.set('e2e:test', 'ok', { EX: 30 });
    const val = await client.get('e2e:test');
    const ok = val === 'ok';
    return { step: 'redis', ok, detail: ok ? undefined : `unexpected ${val}` };
  } catch (err: any) {
    return { step: 'redis', ok: false, detail: err?.message };
  } finally {
    await client.disconnect().catch(() => {});
  }
}

async function run() {
  const checks: Check[] = [];

  // Flow 1: brain -> secrets -> DB -> redis -> engine
  checks.push(await checkHttp('core-secrets', 'http://core-secrets:4202/status'));
  checks.push(await checkPostgres());
  checks.push(await checkRedis());
  checks.push(await checkHttp('engine-trading', 'http://engine-trading:4101/health'));

  // Flow 2: gateway -> engine-solvency
  checks.push(await checkHttp('gateway', 'http://adl-gateway:4000/health'));
  checks.push(await checkHttp('engine-solvency', 'http://engine-solvency:4102/health'));

  // Flow 3: scraper -> pipeline -> eventbus -> brain
  checks.push(await checkHttp('engine-scraper', 'http://engine-scraper:4103/health'));
  checks.push(await checkHttp('core-pipeline', 'http://core-pipeline:4203/health'));
  checks.push(await checkHttp('core-eventbus', 'http://core-eventbus:4212/health'));
  checks.push(await checkHttp('adl-brain', 'http://adl-brain:4001/health'));

  const failed = checks.filter(c => !c.ok);
  console.log(JSON.stringify({ passed: failed.length === 0, checks }, null, 2));
  if (failed.length > 0) process.exit(1);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
