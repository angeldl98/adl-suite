// Pricing engine scaffold
export interface PricingRule {
  id: string;
  metric: string;
  pricePerUnit: number;
}

export class PricingEngine {
  async listRules(): Promise<PricingRule[]> {
    return [];
  }
}
