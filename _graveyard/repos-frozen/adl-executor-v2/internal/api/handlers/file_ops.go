package handlers

import (
    "encoding/json"
    "net/http"

    "adl-executor-v2/internal/core/filesystem"
)

type fileRequest struct {
    Path    string `json:"path"`
    Content string `json:"content"`
}

func (h *Handler) FileOps(w http.ResponseWriter, r *http.Request) {
    var req fileRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        h.logger.Error("invalid file request", err, nil)
        writeJSON(w, http.StatusBadRequest, map[string]interface{}{"error": "invalid payload"})
        return
    }

    validator := filesystem.NewValidator(filesystem.DefaultAllowedPaths(), filesystem.DefaultBlockedPaths())
    protector := filesystem.NewProtector(validator)
    if err := protector.Guard(req.Path); err != nil {
        h.logger.Error("path blocked", err, map[string]interface{}{"path": req.Path})
        writeJSON(w, http.StatusForbidden, map[string]interface{}{"error": "path not allowed"})
        return
    }

    editor := filesystem.NewEditor()
    if err := editor.Write(r.Context(), req.Path, []byte(req.Content)); err != nil {
        h.logger.Error("write failed", err, map[string]interface{}{"path": req.Path})
        writeJSON(w, http.StatusInternalServerError, map[string]interface{}{"error": "write failed"})
        return
    }

    if h.metrics != nil {
        h.metrics.RecordEvent()
    }

    writeJSON(w, http.StatusOK, map[string]interface{}{
        "status":  "ok",
        "message": "write applied",
        "path":    req.Path,
    })
}
