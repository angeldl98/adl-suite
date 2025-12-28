import { logger } from '../../shared/libs/logger';

export interface PartnerToken {
  token: string;
  partnerId: string;
  expiresAt?: string;
}

export class AccessTokenService {
  async issue(_partnerId: string): Promise<PartnerToken> {
    logger.info('Issuing partner token (placeholder)', { partnerId: _partnerId });
    return { token: 'placeholder', partnerId: _partnerId };
  }
}
