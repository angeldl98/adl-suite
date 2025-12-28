import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs-extra';

const execFileAsync = promisify(execFile);
const DIAG_DIR = '/opt/adl-suite/diagnostics';
const METRICS_LOG = '/opt/adl-suite/logs/metrics.log';

async function restart(containerId: string) {
  try {
    await execFileAsync('docker', ['restart', containerId]);
  } catch (err) {
    // log handled in caller
  }
}

async function writeDiagnostics(report: any[]) {
  await fs.ensureDir(DIAG_DIR);
  await fs.writeJson(`${DIAG_DIR}/container-status.json`, report, { spaces: 2 });
  try {
    const { stdout } = await execFileAsync('docker', ['ps', '--format', '{{json .}}']);
    const containers = stdout.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    await fs.writeJson(`${DIAG_DIR}/service-status.json`, containers, { spaces: 2 });
  } catch {}
  try {
    const { stdout } = await execFileAsync('docker', ['stats', '--no-stream', '--format', '{{.Name}} {{.CPUPerc}} {{.MemUsage}}']);
    const resources = stdout.trim().split('\n').filter(Boolean).map(line => {
      const [name, cpu, ...memParts] = line.split(' ');
      return { name, cpu, mem: memParts.join(' ') };
    });
    await fs.writeJson(`${DIAG_DIR}/resource-usage.json`, resources, { spaces: 2 });
    const timestamp = new Date().toISOString();
    await fs.ensureDir('/opt/adl-suite/logs');
    await fs.appendFile(METRICS_LOG, resources.map(r => JSON.stringify({ timestamp, ...r })).join('\n') + '\n');
  } catch {}
}

export async function monitorContainers() {
  try {
    const { stdout } = await execFileAsync('docker', ['ps', '--format', '{{.ID}} {{.Names}} {{.Status}}']);
    const lines = stdout.trim().split('\n').filter(Boolean);
    const report: any[] = [];
    for (const line of lines) {
      const [id, name, ...statusParts] = line.split(' ');
      const status = statusParts.join(' ');
      const isUnhealthy = status.toLowerCase().includes('unhealthy');
      report.push({ id, name, status, unhealthy: isUnhealthy });
      if (isUnhealthy) await restart(id);
    }
    await writeDiagnostics(report);
    return report;
  } catch (err) {
    return [];
  }
}
