package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"adl-brain-v2/internal/core/reasoning"
	"adl-brain-v2/pkg/models"
)

func (h *Handler) Orchestration(w http.ResponseWriter, r *http.Request) {
	var req models.OrchestrationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}

	// No se permite apply desde este endpoint público.
	if req.Apply {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{
			"status": "error",
			"error":  "apply not allowed via orchestration",
		})
		return
	}

	// Si se envía un grafo explícito, ejecútalo directamente.
	if len(req.Graph.Tasks) > 0 {
		graph, err := toTaskGraph(req.Graph)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]interface{}{
				"status": "error",
				"error":  err.Error(),
			})
			return
		}
		if h.metrics != nil {
			h.metrics.RecordReasoningCall()
		}
		res, err := h.reasoner.ExecuteGraph(context.Background(), graph)
		if h.metrics != nil {
			h.metrics.RecordEvent()
		}
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"status": "error",
				"error":  err.Error(),
				"trace":  res.Trace,
			})
			return
		}
		writeJSON(w, http.StatusOK, models.OrchestrationResponse{
			Status:  "ok",
			Summary: res.Summary,
			Trace:   traceToMaps(res.Trace),
			Graph:   req.Graph,
		})
		return
	}

	// Caso contrario, usar pipeline completo a partir del input.
	if h.metrics != nil {
		h.metrics.RecordReasoningCall()
	}
	res, err := h.reasoner.OrchestrateRequest(context.Background(), req)
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
			"trace":  res.Trace,
		})
		return
	}

	writeJSON(w, http.StatusOK, models.OrchestrationResponse{
		Status:     "ok",
		Summary:    res.Summary,
		Trace:      traceToMaps(res.Trace, res.Structured),
		Safety:     res.SafetyWarnings,
		Memory:     res.MemoryStats,
		Reflection: res.Reflection,
		Policy:     res.Policy,
		Graph:      toModelGraph(res.Graph),
	})
}

func traceToMaps(trace []reasoning.TraceEvent, structured []models.TraceEntry) []map[string]interface{} {
	out := make([]map[string]interface{}, 0, len(trace)+len(structured))
	for _, e := range trace {
		out = append(out, map[string]interface{}{
			"event":  e.Event,
			"fields": e.Fields,
		})
	}
	for _, s := range structured {
		out = append(out, map[string]interface{}{
			"step":   s.Step,
			"detail": s.Detail,
			"data":   s.Data,
			"error":  s.Error,
			"role":   s.Role,
		})
	}
	return out
}
