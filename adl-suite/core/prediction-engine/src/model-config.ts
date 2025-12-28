export interface ModelConfig {
  name: string;
  version: string;
  parameters?: Record<string, unknown>;
}

export class ModelConfigStore {
  async list(): Promise<ModelConfig[]> { return []; }
  async get(_name: string): Promise<ModelConfig | null> { return null; }
}









