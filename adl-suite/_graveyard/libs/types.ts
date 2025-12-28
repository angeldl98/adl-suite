// Shared interfaces for V3 scaffold (no runtime logic).
export interface Entity {
  id: string;
  type: string;
  name: string;
  description?: string;
  labels?: string[];
}

export interface Dataset {
  id: string;
  name: string;
  source?: string;
  schema?: Record<string, unknown>;
}

export interface Pipeline {
  id: string;
  name: string;
  steps?: string[];
  owner?: string;
}

export interface Engine {
  id: string;
  name: string;
  kind: 'trading' | 'solvency' | 'scraper' | 'custom' | string;
  status?: 'active' | 'inactive' | 'degraded';
}

export interface Policy {
  id: string;
  description?: string;
  rules?: Record<string, unknown>;
}









