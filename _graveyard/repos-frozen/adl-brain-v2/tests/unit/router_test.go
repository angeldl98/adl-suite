package unit

import (
    "net/http"
    "net/http/httptest"
    "testing"

    "adl-brain-v2/internal/api"
    "adl-brain-v2/internal/config"
    "adl-brain-v2/internal/logging"
)

func TestHealthEndpoint(t *testing.T) {
    srv := api.NewServer(config.Load(), logging.New())
    req := httptest.NewRequest(http.MethodGet, "/health", nil)
    rec := httptest.NewRecorder()

    srv.Handler().ServeHTTP(rec, req)

    if rec.Code != http.StatusOK {
        t.Fatalf("expected 200 got %d", rec.Code)
    }
}
