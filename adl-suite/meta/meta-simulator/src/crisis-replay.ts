import { logger } from '../../shared/libs/logger';

export class CrisisReplay {
  async replay(_id: string): Promise<boolean> {
    logger.info('Replaying crisis (placeholder)', { id: _id });
    return false;
  }
}
