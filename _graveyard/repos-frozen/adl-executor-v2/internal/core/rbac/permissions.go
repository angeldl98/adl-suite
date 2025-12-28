package rbac

func DefaultPolicies() []Policy {
    return []Policy{
		{Role: "system", Permissions: []string{"*"}},
		{Role: "brain", Permissions: []string{"plan.read", "plan.write", "exec.run"}},
		{Role: "user", Permissions: []string{"plan.read"}},
    }
}
