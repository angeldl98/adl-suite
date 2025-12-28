package middleware

import (
	"net/http"

	"adl-executor-v2/internal/core/filesystem"
)

func (m *Middleware) PathValidator(next http.Handler) http.Handler {
	validator := filesystem.NewValidator(filesystem.DefaultAllowedPaths(), filesystem.DefaultBlockedPaths())
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// En este punto solo aseguramos que si viene header X-ADL-PATH se valida.
		targetPath := r.Header.Get("X-ADL-PATH")
		if targetPath != "" && !validator.IsAllowed(targetPath) {
			http.Error(w, "path not allowed", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
