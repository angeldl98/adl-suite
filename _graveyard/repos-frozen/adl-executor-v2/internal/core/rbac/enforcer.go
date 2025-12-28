package rbac

import "fmt"

type Enforcer struct {
	policies []Policy
}

func NewEnforcer(policies []Policy) *Enforcer {
	return &Enforcer{policies: policies}
}

func (e *Enforcer) Can(role, permission string) error {
	for _, p := range e.policies {
		if p.Role != role {
			continue
		}
		for _, allowed := range p.Permissions {
			if allowed == "*" || allowed == permission {
				return nil
			}
		}
	}
	return fmt.Errorf("permission denied for role %s on %s", role, permission)
}
package rbac

import "errors"

type Enforcer struct {
    policies map[string]Policy
}

func NewEnforcer(policies []Policy) *Enforcer {
    idx := map[string]Policy{}
    for _, p := range policies {
        idx[p.Role] = p
    }
    return &Enforcer{policies: idx}
}

func (e *Enforcer) Can(role, permission string) error {
    if role == "" {
        return errors.New("role required")
    }
    if permList, ok := e.policies[role]; ok {
        for _, p := range permList.Permissions {
            if p == permission || p == "*" {
                return nil
            }
        }
    }
    return errors.New("permission denied")
}
