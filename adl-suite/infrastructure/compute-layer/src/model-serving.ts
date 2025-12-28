import { logger } from '../../shared/libs/logger';

export interface ServingEndpoint {
  name: string;
  url: string;
}

export class ModelServing {
  async list(): Promise<ServingEndpoint[]> {
    logger.info('Listing serving endpoints (placeholder)');
    return [];
  }
}
