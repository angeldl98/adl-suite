package middleware

import "net/http"

func (m *Middleware) Auth(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // Placeholder de autenticación/autorización.
        next.ServeHTTP(w, r)
    })
}
