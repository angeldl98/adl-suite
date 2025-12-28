package unit

import (
    "testing"

    "adl-executor-v2/internal/core/rbac"
)

func TestRBACAllowsAdmin(t *testing.T) {
    enforcer := rbac.NewEnforcer(rbac.DefaultPolicies())
	if err := enforcer.Can("system", "exec.run"); err != nil {
		t.Fatalf("expected system to be allowed: %v", err)
    }
}
