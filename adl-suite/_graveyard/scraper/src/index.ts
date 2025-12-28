import { logger } from '../../shared/libs/logger';

export class ServiceModule {
  constructor(private name: string) {}

  async status(): Promise<string> {
    logger.info(`Service ${this.name} status check (placeholder)`);
    return 'pending';
  }
}
