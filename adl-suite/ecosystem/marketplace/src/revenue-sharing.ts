export interface RevenueShare {
  appId: string;
  revSharePct: number;
}

export class RevenueSharingService {
  async terms(_appId: string): Promise<RevenueShare> {
    return { appId: _appId, revSharePct: 0.0 };
  }
}
