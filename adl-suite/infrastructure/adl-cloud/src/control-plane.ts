import { logger } from '../../shared/libs/logger';

export interface CloudResource {
  id: string;
  type: string;
  spec: Record<string, unknown>;
}

export class ControlPlane {
  async listResources(): Promise<CloudResource[]> {
    logger.info('Listing cloud resources (placeholder)');
    return [];
  }
}
