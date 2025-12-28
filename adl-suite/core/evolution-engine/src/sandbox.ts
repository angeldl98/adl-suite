import { logger } from '../../shared/libs/logger';

export interface SandboxRun {
  id: string;
  scenario: string;
  status: 'pending' | 'running' | 'complete' | 'failed';
}

// Sandbox para experimentos (stub).
export class SandboxRunner {
  async start(_scenario: string): Promise<SandboxRun> {
    logger.info('Starting sandbox scenario (placeholder)');
    return { id: 'sandbox-1', scenario: _scenario, status: 'pending' };
  }
}
