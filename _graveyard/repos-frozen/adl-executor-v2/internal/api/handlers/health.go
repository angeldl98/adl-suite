package handlers

import "net/http"

func (h *Handler) Health(w http.ResponseWriter, _ *http.Request) {
    payload := map[string]interface{}{
        "status":  "ok",
        "service": "adl-executor-v2",
    }
    if h.metrics != nil {
        payload["uptime_seconds"] = h.metrics.UptimeSeconds()
        payload["last_event_timestamp"] = h.metrics.LastEventTimestamp()
    }
    writeJSON(w, http.StatusOK, payload)
}
