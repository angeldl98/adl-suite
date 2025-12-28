package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"adl-brain-v2/internal/core/memory"
	"adl-brain-v2/internal/core/observability"
	"adl-brain-v2/internal/models"
	pkgmodels "adl-brain-v2/pkg/models"
)

// POST /cognitive/orchestrate (internal-only)
func (h *Handler) CognitiveOrchestrate(w http.ResponseWriter, r *http.Request) {
	if !isInternal(r) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	var req pkgmodels.OrchestrationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}
	// Forzar solo propuesta; sin apply.
	req.Apply = false

	if h.metrics != nil {
		h.metrics.RecordReasoningCall()
	}
	result, err := h.reasoner.OrchestrateRequest(context.Background(), req)
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
			"trace":  traceToMaps(result.Trace, result.Structured),
		})
		return
	}

	// Observability hook
	_ = h.obs.Send(context.Background(), observability.Event{
		Type:     "brain_trace",
		ID:       result.ID,
		Severity: "info",
		Summary:  result.Summary,
		TraceID:  r.Header.Get("X-Trace-ID"),
	})

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status": "ok",
		"id":     result.ID,
		"trace":  traceToMaps(result.Trace, result.Structured),
		"timeline": result.Timeline,
		"graph":  toModelGraph(result.Graph),
		"policy": result.Policy,
		"safety_warnings": result.SafetyWarnings,
		"executor": result.ExecutorInfo,
		"memory": result.MemoryStats,
		"reflection": result.Reflection,
		"summary": result.Summary,
	})
}

// GET /cognitive/trace/:id (roles: system|brain)
func (h *Handler) CognitiveTrace(w http.ResponseWriter, r *http.Request) {
	if !allowRole(r, []string{"system", "brain"}) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/cognitive/trace/")
	if id == "" {
		http.Error(w, "trace id required", http.StatusBadRequest)
		return
	}
	entry, found, err := h.longterm.Get(id)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if !found {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	filter := r.URL.Query().Get("filter")
	payload := map[string]interface{}{
		"id":         entry.ID,
		"created_at": entry.CreatedAt,
		"tags":       entry.Tags,
		"summary":    entry.Summary,
	}
	switch filter {
	case "policy":
		payload["policy"] = entry.Policy
	case "safety":
		payload["safety"] = entry.Safety
	case "executor":
		payload["executor"] = entry.Executor
	default:
		payload["trace"] = entry.Trace
		payload["timeline"] = entry.Timeline
		payload["policy"] = entry.Policy
		payload["safety"] = entry.Safety
		payload["executor"] = entry.Executor
		payload["memory"] = entry.Memory
		payload["reflection"] = entry.Reflection
	}
	writeJSON(w, http.StatusOK, payload)
}

// GET /cognitive/memory (roles: system|brain)
func (h *Handler) CognitiveMemory(w http.ResponseWriter, r *http.Request) {
	if !allowRole(r, []string{"system", "brain"}) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	stats := h.longterm.Stats()
	summaries, _ := h.longterm.Summaries(20)
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"stats":      stats,
		"summaries":  summaries,
	})
}

// GET /cognitive/catalog (roles: system|brain)
func (h *Handler) CognitiveCatalog(w http.ResponseWriter, r *http.Request) {
	if !allowRole(r, []string{"system", "brain"}) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"tools": []string{"diff_plan", "execute", "command", "orchestrate"},
		"policies": []string{
			"brain edits limited to internal/core and internal/api",
			"executor edits limited to internal/core and internal/api",
			"no system paths",
			"no Phase 3–7",
		},
		"roles": []string{"system", "brain", "user"},
		"constraints": []string{
			"apply only via internal tools",
			"sandboxed commands only",
		},
	})
}

func allowRole(r *http.Request, roles []string) bool {
	role := r.Header.Get("X-ADL-ROLE")
	for _, allowed := range roles {
		if role == allowed {
			return true
		}
	}
	return false
}

// Helpers for longterm retrieval and sanitization (basic).
func sanitizePath(path string) string {
	blocked := []string{"/root", "/bin", "/etc", "/proc", "/sys", "/usr", "/var"}
	for _, b := range blocked {
		if strings.HasPrefix(path, b) {
			return "[redacted]"
		}
	}
	return path
}

// Optional: latest traces retrieval (not exposed yet).
func (h *Handler) latestTraces(n int) ([]memory.Entry, error) {
	if n <= 0 {
		n = 5
	}
	return h.longterm.Latest(n)
}

// parseLimit from query parameter.
func parseLimit(r *http.Request, key string, def int) int {
	val := r.URL.Query().Get(key)
	if val == "" {
		return def
	}
	if n, err := strconv.Atoi(val); err == nil && n > 0 {
		return n
	}
	return def
}

