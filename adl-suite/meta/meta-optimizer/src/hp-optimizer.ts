import { logger } from '../../shared/libs/logger';

export class HpOptimizer {
  async tune(_config: unknown): Promise<string> {
    logger.info('Tuning hyperparameters (placeholder)');
    return 'not-implemented';
  }
}
