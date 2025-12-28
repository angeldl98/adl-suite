import { logger } from '../../shared/libs/logger';

// Auto-deploy deshabilitado en scaffold.
export class AutoDeploy {
  enabled = false;

  async planRelease(): Promise<string> {
    logger.warn('Auto-deploy disabled (placeholder)');
    return 'disabled';
  }
}
