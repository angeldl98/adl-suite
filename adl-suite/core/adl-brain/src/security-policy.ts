export interface PolicyDecision { allow: boolean; reason?: string; }

export class SecurityPolicy {
  async evaluate(_context: Record<string, unknown>): Promise<PolicyDecision> {
    // TODO: hook to policy engine
    return { allow: true, reason: 'placeholder' };
  }
}









