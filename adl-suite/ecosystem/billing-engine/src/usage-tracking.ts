import { logger } from '../../shared/libs/logger';

export interface UsageRecord {
  resource: string;
  units: number;
  metadata?: Record<string, unknown>;
}

export class UsageTrackingAdapter {
  async record(_usage: UsageRecord): Promise<void> {
    logger.info('Recording usage (placeholder)');
  }
}
