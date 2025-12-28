import { logger } from '../../shared/libs/logger';

export class SyncProtocol {
  async sync(_nodeId: string): Promise<boolean> {
    logger.info('Syncing edge node (placeholder)', { nodeId: _nodeId });
    return true;
  }
}
