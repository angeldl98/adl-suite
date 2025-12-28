package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"adl-executor-v2/pkg/models"
)

type ApplyDevResponse struct {
	Status string                 `json:"status"`
	Diffs  []models.FileDiff      `json:"diffs,omitempty"`
	Trace  map[string]interface{} `json:"trace"`
}

// ApplyDev valida cabeceras, paths y ejecuta ApplyChangesDev con backups.
func (h *Handler) ApplyDev(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-ADL-INTERNAL") != "true" {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden"})
		return
	}
	if role := r.Header.Get("X-ADL-ROLE"); role != "brain" {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{"status": "forbidden", "error": "role_required"})
		return
	}
	var req models.DiffRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}
	if len(req.Operations) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "operations required",
		})
		return
	}

	if h.metrics != nil {
		h.metrics.RecordDiffOps(len(req.Operations))
	}

	diffs, trace, err := h.diff.ApplyDev(context.Background(), req.Operations, h.workspace)
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil && len(trace.Errors) == 0 {
		trace.Errors = append(trace.Errors, err.Error())
	}

	resp := ApplyDevResponse{
		Status: "ok",
		Diffs:  diffs,
		Trace: map[string]interface{}{
			"applied_ops":  trace.AppliedOps,
			"skipped_ops":  trace.SkippedOps,
			"backup_paths": trace.BackupPaths,
			"warnings":     trace.Warnings,
			"errors":       trace.Errors,
		},
	}
	status := http.StatusOK
	if err != nil {
		resp.Status = "error"
	}
	writeJSON(w, status, resp)
}
