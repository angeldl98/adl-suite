import { logger } from '../../shared/libs/logger';

export class ScenarioSimulator {
  async run(_scenario: string): Promise<string> {
    logger.info('Running scenario simulation (placeholder)', { scenario: _scenario });
    return 'simulated';
  }
}
