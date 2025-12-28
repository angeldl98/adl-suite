import { ModelConfig } from './model-config';

export interface PredictionRequest {
  model: string;
  input: unknown;
}

export interface PredictionResult {
  output: unknown;
  modelConfig?: ModelConfig;
}

export class Predictor {
  async predict(_req: PredictionRequest): Promise<PredictionResult> {
    // TODO: implementar inferencia real
    return { output: null };
  }
}









