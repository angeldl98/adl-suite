export interface PipelineInfo {
  id: string;
  name: string;
  steps: string[];
}

export class PipelineRegistry {
  async list(): Promise<PipelineInfo[]> { return []; }
  async register(_pipeline: PipelineInfo): Promise<void> { /* TODO */ }
}









