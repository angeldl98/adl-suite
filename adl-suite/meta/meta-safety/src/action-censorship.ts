import { logger } from '../../shared/libs/logger';

export class ActionCensorship {
  async evaluate(_action: string): Promise<'allow' | 'deny' | 'review'> {
    logger.info('Evaluating action (placeholder)', { action: _action });
    return 'review';
  }
}
