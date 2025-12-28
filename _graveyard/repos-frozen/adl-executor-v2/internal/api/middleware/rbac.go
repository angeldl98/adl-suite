package middleware

import (
	"net/http"

	"adl-executor-v2/internal/core/rbac"
)

// Require envuelve un handler aplicando RBAC sobre un permiso.
func (m *Middleware) Require(permission string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if m.enforcer == nil {
			m.enforcer = rbac.NewEnforcer(rbac.DefaultPolicies())
		}
		role := r.Header.Get("X-ADL-ROLE")
		if role == "" {
			role = "user"
		}
		if err := m.enforcer.Can(role, permission); err != nil {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

