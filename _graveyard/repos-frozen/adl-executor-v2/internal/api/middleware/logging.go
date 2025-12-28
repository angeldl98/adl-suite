package middleware

import (
    "net/http"
    "time"
)

func (m *Middleware) Logging(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        start := time.Now()
        if m.metrics != nil {
            m.metrics.RecordRequest()
        }
        next.ServeHTTP(w, r)
        m.logger.Info("request", map[string]interface{}{
            "method":  r.Method,
            "path":    r.URL.Path,
            "latency": time.Since(start).String(),
        })
    })
}
