import { logger } from '../../shared/libs/logger';

export class AuditLogger {
  async record(event: string, payload: unknown): Promise<void> {
    logger.info('audit', { event, payload });
  }
}









