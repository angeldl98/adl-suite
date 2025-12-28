import { logger } from '../../shared/libs/logger';

export class OrchestrationService {
  async plan(_action: string): Promise<string> {
    logger.info('Planning orchestration (placeholder)', { action: _action });
    return 'plan-placeholder';
  }
}
