export interface ExecutionTask { id: string; type: string; payload?: unknown; }

export class ExecutorRouter {
  async route(task: ExecutionTask): Promise<string> {
    // TODO: routing real
    return `routed:${task.id}`;
  }
}









