import { logger } from '../../shared/libs/logger';
import { ScanResult } from './world-scanner';

export interface ComparisonResult {
  baselineId: string;
  candidateId: string;
  deltas: Record<string, unknown>;
}

// Compara dos snapshots (stub).
export class Comparator {
  compare(_baseline: ScanResult, _candidate: ScanResult): ComparisonResult {
    logger.debug('Comparing snapshots (placeholder)');
    // TODO: implementar diff real
    return { baselineId: 'baseline', candidateId: 'candidate', deltas: {} };
  }
}
