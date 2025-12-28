import { logger } from '../../shared/libs/logger';

export interface AccessRequest {
  datasetId: string;
  requester: string;
  purpose?: string;
}

export class AccessControlService {
  async request(_req: AccessRequest): Promise<string> {
    logger.info('Access request (placeholder)', { datasetId: _req.datasetId });
    return 'pending';
  }
}
