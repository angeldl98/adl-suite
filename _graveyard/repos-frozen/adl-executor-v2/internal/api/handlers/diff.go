package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"adl-executor-v2/pkg/models"
)

func (h *Handler) Diff(w http.ResponseWriter, r *http.Request) {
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

	var (
		diffs []models.FileDiff
		err   error
	)
	if req.Apply {
		diffs, err = h.diff.Apply(context.Background(), req.Operations)
	} else {
		diffs, err = h.diff.Propose(context.Background(), req.Operations)
	}
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
		})
		return
	}

	writeJSON(w, http.StatusOK, models.DiffResponse{
		Status: "ok",
		Diffs:  diffs,
	})
}
