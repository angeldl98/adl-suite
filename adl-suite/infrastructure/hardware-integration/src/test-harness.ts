import { logger } from '../../shared/libs/logger';

export class HardwareTestHarness {
  async run(_adapterName: string): Promise<string> {
    logger.info('Running hardware test (placeholder)', { adapter: _adapterName });
    return 'not-implemented';
  }
}
