import { logger } from '../../shared/libs/logger';

export interface GpuJob {
  id: string;
  model: string;
  status: 'queued' | 'running' | 'done';
}

export class GpuJobQueue {
  async enqueue(_job: GpuJob): Promise<string> {
    logger.info('Enqueue GPU job (placeholder)', { jobId: _job.id });
    return _job.id;
  }
}
