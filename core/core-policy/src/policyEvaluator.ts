import { minimatch } from 'minimatch';
import { EvaluationContext, EvaluationResult, Policy } from './policyTypes';

function matches(policy: Policy, ctx: EvaluationContext) {
  switch (policy.type) {
    case 'route_permissions': {
      const routePattern = policy.match?.route as string | undefined;
      if (routePattern && ctx.route && !minimatch(ctx.route, routePattern)) return false;
      return true;
    }
    case 'service_access': {
      const from = policy.match?.from as string | undefined;
      const to = policy.match?.to as string | undefined;
      if (from && ctx.service && from !== ctx.service) return false;
      if (to && ctx.targetService && to !== ctx.targetService) return false;
      return true;
    }
    case 'data_movement': {
      const dataTag = policy.match?.tag as string | undefined;
      if (dataTag && ctx.dataTag && dataTag !== ctx.dataTag) return false;
      return true;
    }
    case 'pipeline_permissions': {
      const pipeline = policy.match?.pipeline as string | undefined;
      if (pipeline && ctx.pipeline && pipeline !== ctx.pipeline) return false;
      return true;
    }
    default:
      return false;
  }
}

function checkAllowDeny(policy: Policy, ctx: EvaluationContext): EvaluationResult {
  const role = ctx.role || ctx.apiKeyRole || 'read-only';
  const allow = policy.allow || [];
  const deny = policy.deny || [];
  if (deny.includes(role)) return { allow: false, reason: `Denied by ${policy.id}` , matchedPolicy: policy};
  if (allow.length === 0 || allow.includes(role)) return { allow: true, reason: `Allowed by ${policy.id}`, matchedPolicy: policy };
  return { allow: false, reason: `Role ${role} not allowed by ${policy.id}`, matchedPolicy: policy };
}

export function evaluatePolicies(policies: Policy[], ctx: EvaluationContext): EvaluationResult {
  for (const policy of policies) {
    if (!matches(policy, ctx)) continue;
    const res = checkAllowDeny(policy, ctx);
    return res;
  }
  // default allow if no matching policy
  return { allow: true, reason: 'no_matching_policy' };
}
