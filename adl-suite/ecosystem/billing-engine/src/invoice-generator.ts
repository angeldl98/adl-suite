import { UsageRecord } from './usage-tracking';

export interface Invoice {
  id: string;
  total: number;
  currency: string;
  lineItems: UsageRecord[];
}

export class InvoiceGenerator {
  async generate(_usage: UsageRecord[]): Promise<Invoice> {
    return { id: 'inv-1', total: 0, currency: 'USD', lineItems: _usage };
  }
}
