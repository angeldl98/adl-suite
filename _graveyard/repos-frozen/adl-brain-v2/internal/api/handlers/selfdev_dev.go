package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"adl-brain-v2/internal/core/executor"
	"adl-brain-v2/internal/core/memory"
	"adl-brain-v2/internal/core/observability"
	"adl-brain-v2/internal/core/policy"
	"path/filepath"
)

type applyDevRequest struct {
	Operations []executor.FileOperation `json:"operations"`
	Notes      string                   `json:"notes,omitempty"`
}

type fixRunRequest struct {
	Error string   `json:"error,omitempty"`
	Logs  string   `json:"logs,omitempty"`
	Hints []string `json:"hints,omitempty"`
}

// SelfDevApplyDev valida políticas, ejecuta apply_dev en executor y corre pipeline DEV.
func (h *Handler) SelfDevApplyDev(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-ADL-INTERNAL") != "true" || r.Header.Get("X-ADL-ROLE") != "brain" {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden"})
		return
	}
	var req applyDevRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"status": "error", "error": "invalid json"})
		return
	}
	if len(req.Operations) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"status": "error", "error": "operations required"})
		return
	}

	// Policy & safety
	polOps := make([]policy.FileOperation, 0, len(req.Operations))
	for _, op := range req.Operations {
		polOps = append(polOps, policy.FileOperation{Path: op.Path})
	}
	polDecision := h.policy.ValidateOperations(polOps, true)
	if !polDecision.Allowed {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden", "error": polDecision.Reason})
		return
	}
	safetyRes := h.safety.ReviewOperations(req.Operations, true)
	if !safetyRes.Allowed {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden", "error": safetyRes.Reason})
		return
	}
	for _, op := range req.Operations {
		if err := h.exec.ValidatePath(op.Path); err != nil {
			writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden", "error": err.Error()})
			return
		}
	}

	ctx := r.Context()
	execResp, execErr := h.exec.ApplyChangesDev(ctx, req.Operations)

	// DEV pipeline (best-effort)
	pipelineRes, pipelineErr := h.testrun.RunAll(ctx)

	trace := map[string]interface{}{
		"policy":   polDecision,
		"safety":   safetyRes,
		"executor": execResp.Trace,
		"pipeline": pipelineRes,
	}
	if pipelineErr != nil {
		trace["pipeline_error"] = pipelineErr.Error()
	}
	if execErr != nil {
		trace["executor_error"] = execErr.Error()
	}

	_, _ = h.longterm.AddTrace(context.Background(), memory.TraceRecord{
		Tags:    []string{"ultradev", "apply_dev"},
		Summary: "apply_dev ejecutado en workspace DEV",
		Trace:   trace,
		Input:   req.Notes,
	})
	_ = h.obs.Send(context.Background(), observability.Event{
		Type:     "selfdev_event",
		Severity: "info",
		Summary:  "apply_dev executed",
	})

	status := http.StatusOK
	respStatus := "ok"
	if execErr != nil {
		respStatus = "error"
	}
	writeJSON(w, status, map[string]interface{}{
		"status": respStatus,
		"diffs":  execResp.Diffs,
		"trace":  trace,
	})
}

// SelfDevFixRun ingest logs/errors y devuelve plan/diffs propuestos (sin aplicar).
func (h *Handler) SelfDevFixRun(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-ADL-INTERNAL") != "true" || r.Header.Get("X-ADL-ROLE") != "brain" {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden"})
		return
	}
	var req fixRunRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"status": "error", "error": "invalid json"})
		return
	}

	plan := []string{
		"Reproducir fallo en workspace DEV",
		"Inspeccionar logs/stacktrace provistos",
		"Generar propuesta de diff limitada a ULTRADEV_WORKSPACE_ROOT",
		"Ejecutar pipeline lint->test->health en DEV",
		"Preparar diff para revisión humana (sin apply automático)",
	}
	diffProposals := []executor.FileOperation{
		{
			Path:    filepath.Join(h.workspace, "notes", "fix_plan.txt"),
			Content: "Propuesta de fix (placeholder). Ajustar tras análisis real.\nInputs:\n" + req.Error + "\n" + req.Logs,
		},
	}

	trace := map[string]interface{}{
		"received_error": req.Error,
		"received_logs":  req.Logs,
		"hints":          req.Hints,
		"plan":           plan,
		"diff_proposals": diffProposals,
		"next":           "No se aplica automáticamente; requiere revisión humana.",
	}

	_, _ = h.longterm.AddTrace(context.Background(), memory.TraceRecord{
		Tags:    []string{"ultradev", "fix_run"},
		Summary: "fix_run sugerido en workspace DEV",
		Trace:   trace,
		Input:   req.Error,
	})
	_ = h.obs.Send(context.Background(), observability.Event{
		Type:     "selfdev_event",
		Severity: "info",
		Summary:  "fix_run analyzed",
		TraceID:  time.Now().UTC().Format(time.RFC3339Nano),
	})

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status":         "ok",
		"plan":           plan,
		"diff_proposals": diffProposals,
		"trace":          trace,
	})
}
