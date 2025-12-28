import { logger } from '../../shared/libs/logger';

export interface ScanResult {
  snapshotId: string;
  findings: Record<string, unknown>;
}

// Escáner del entorno (stub).
export class WorldScanner {
  async scan(): Promise<ScanResult> {
    logger.info('Scanning world (placeholder)');
    // TODO: integrar fuentes externas
    return { snapshotId: 'placeholder', findings: {} };
  }
}
