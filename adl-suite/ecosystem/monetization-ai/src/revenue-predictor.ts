import { logger } from '../../shared/libs/logger';

export class RevenuePredictor {
  async predict(_inputs: unknown): Promise<number> {
    logger.info('Predicting revenue (placeholder)');
    return 0;
  }
}
