export interface PlanStep { id: string; description: string; }

export class Planner {
  async buildPlan(goal: string): Promise<PlanStep[]> {
    // TODO: plan real
    return [{ id: 'step-1', description: `Plan for ${goal}` }];
  }
}









