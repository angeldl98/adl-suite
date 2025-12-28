package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"adl-brain-v2/internal/core/executor"
	"adl-brain-v2/internal/core/policy"
	"adl-brain-v2/pkg/models"
)

func (h *Handler) Tools(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status":  "ok",
		"message": "internal tools available",
		"endpoints": []string{
			"/tools/diff_plan",
			"/tools/execute",
			"/tools/command",
		},
	})
}

// POST /tools/diff_plan
func (h *Handler) ToolsDiffPlan(w http.ResponseWriter, r *http.Request) {
	if !isInternal(r) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	var req models.DiffPlanRequest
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

	ops := make([]executor.FileOperation, 0, len(req.Operations))
	for _, op := range req.Operations {
		if dec := h.policy.ValidateOperations([]policy.FileOperation{{Path: op.Path}}, false); !dec.Allowed {
			writeJSON(w, http.StatusForbidden, map[string]interface{}{
				"status": "error",
				"error":  dec.Reason,
			})
			return
		}
		if err := h.exec.ValidatePath(op.Path); err != nil {
			writeJSON(w, http.StatusForbidden, map[string]interface{}{
				"status": "error",
				"error":  err.Error(),
			})
			return
		}
		ops = append(ops, executor.FileOperation{Path: op.Path, Content: op.Content})
	}
	if review := h.safety.ReviewOperations(ops, false); !review.Allowed {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{
			"status": "error",
			"error":  review.Reason,
		})
		return
	}
	resp, err := h.exec.ProposeChanges(context.Background(), ops)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
		})
		return
	}
	writeJSON(w, http.StatusOK, models.DiffResponse{
		Status: resp.Status,
		Diffs:  toModelDiffs(resp.Diffs),
	})
}

// POST /tools/execute
func (h *Handler) ToolsExecute(w http.ResponseWriter, r *http.Request) {
	if !isInternal(r) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	var req models.DiffApplyRequest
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
	ops := make([]executor.FileOperation, 0, len(req.Operations))
	for _, op := range req.Operations {
		if dec := h.policy.ValidateOperations([]policy.FileOperation{{Path: op.Path}}, true); !dec.Allowed {
			writeJSON(w, http.StatusForbidden, map[string]interface{}{
				"status": "error",
				"error":  dec.Reason,
			})
			return
		}
		if err := h.exec.ValidatePath(op.Path); err != nil {
			writeJSON(w, http.StatusForbidden, map[string]interface{}{
				"status": "error",
				"error":  err.Error(),
			})
			return
		}
		ops = append(ops, executor.FileOperation{Path: op.Path, Content: op.Content})
	}
	if review := h.safety.ReviewOperations(ops, true); !review.Allowed {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{
			"status": "error",
			"error":  review.Reason,
		})
		return
	}
	resp, err := h.exec.ApplyChanges(context.Background(), ops)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
		})
		return
	}
	writeJSON(w, http.StatusOK, models.DiffResponse{
		Status: resp.Status,
		Diffs:  toModelDiffs(resp.Diffs),
	})
}

// POST /tools/command
func (h *Handler) ToolsCommand(w http.ResponseWriter, r *http.Request) {
	if !isInternal(r) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	var req models.Command
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}
	if dec := h.policy.ValidateCommand(policy.Command{Cmd: req.Cmd}); !dec.Allowed {
		writeJSON(w, http.StatusForbidden, map[string]interface{}{
			"status": "error",
			"error":  dec.Reason,
		})
		return
	}
	result, err := h.exec.RunCommand(context.Background(), executor.Command{
		Cmd:        req.Cmd,
		Args:       req.Args,
		TimeoutSec: req.TimeoutSec,
	})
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
		"result": models.CommandResult{
			Stdout:   result.Stdout,
			Stderr:   result.Stderr,
			ExitCode: result.ExitCode,
			Timeout:  result.Timeout,
		},
	})
}

func isInternal(r *http.Request) bool {
	return strings.EqualFold(r.Header.Get("X-ADL-INTERNAL"), "true")
}

func toModelDiffs(in []executor.FileDiff) []models.FileDiff {
	out := make([]models.FileDiff, 0, len(in))
	for _, d := range in {
		out = append(out, models.FileDiff{
			Path:      d.Path,
			Operation: d.Operation,
			Patch:     d.Patch,
		})
	}
	return out
}
