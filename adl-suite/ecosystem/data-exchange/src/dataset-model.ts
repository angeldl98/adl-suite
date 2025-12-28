export interface ExchangeDataset {
  id: string;
  name: string;
  owner: string;
  visibility: 'public' | 'private' | 'partners';
}
