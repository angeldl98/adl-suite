package middleware

import (
    "net/http"
)

func (m *Middleware) Recovery(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        defer func() {
            if rec := recover(); rec != nil {
                m.logger.Error("panic recovered", nil, map[string]interface{}{"panic": rec})
                w.WriteHeader(http.StatusInternalServerError)
            }
        }()
        next.ServeHTTP(w, r)
    })
}
