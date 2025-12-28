import { logger } from '../../shared/libs/logger';

export class MultiModelComparison {
  async compare(_models: string[]): Promise<Record<string, unknown>> {
    logger.info('Comparing models (placeholder)', { models: _models });
    return {};
  }
}
