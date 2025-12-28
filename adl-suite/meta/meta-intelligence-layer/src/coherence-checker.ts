import { logger } from '../../shared/libs/logger';

export class CoherenceChecker {
  async check(_signal: unknown): Promise<boolean> {
    logger.info('Checking coherence (placeholder)');
    return true;
  }
}
