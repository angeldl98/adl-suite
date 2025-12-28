import { logger } from '../../shared/libs/logger';
import { MarketplaceApp } from './apps-model';

export class InstallationPipeline {
  async install(_app: MarketplaceApp): Promise<string> {
    logger.info('Installing app (placeholder)', { app: _app.id });
    return `installed-${_app.id}`;
  }
}
