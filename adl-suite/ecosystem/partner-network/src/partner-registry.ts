import { logger } from '../../shared/libs/logger';

export interface Partner {
  id: string;
  name: string;
  scopes: string[];
}

export class PartnerRegistry {
  async register(_partner: Partner): Promise<Partner> {
    logger.info('Registering partner (placeholder)', { partner: _partner.id });
    return _partner;
  }
  async list(): Promise<Partner[]> {
    logger.debug('Listing partners (placeholder)');
    return [];
  }
}
