package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"adl-executor-v2/pkg/models"
)

func (h *Handler) Command(w http.ResponseWriter, r *http.Request) {
	var req models.Command
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}

	if h.metrics != nil {
		h.metrics.RecordCommand()
	}
	result, err := h.runner.Run(context.Background(), req)
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
			"result": result,
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status": "ok",
		"result": result,
	})
}
