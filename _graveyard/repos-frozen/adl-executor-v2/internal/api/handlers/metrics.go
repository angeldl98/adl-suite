package handlers

import (
    "fmt"
    "net/http"
    "strings"
    "sync/atomic"
    "time"
)

// Metrics captura contadores básicos del executor.
type Metrics struct {
    startTime     time.Time
    lastEventUnix atomic.Int64
    requests      atomic.Uint64
    commands      atomic.Uint64
    diffOps       atomic.Uint64
}

func NewMetrics() *Metrics {
    now := time.Now().UTC()
    m := &Metrics{startTime: now}
    m.lastEventUnix.Store(now.Unix())
    return m
}

func (m *Metrics) touch() {
    m.lastEventUnix.Store(time.Now().UTC().Unix())
}

func (m *Metrics) RecordRequest() {
    m.touch()
    m.requests.Add(1)
}

func (m *Metrics) RecordCommand() {
    m.touch()
    m.commands.Add(1)
}

func (m *Metrics) RecordDiffOps(n int) {
    if n > 0 {
        m.touch()
        m.diffOps.Add(uint64(n))
    }
}

func (m *Metrics) RecordEvent() {
    m.touch()
}

func (m *Metrics) UptimeSeconds() float64 {
    return time.Since(m.startTime).Seconds()
}

func (m *Metrics) LastEventTimestamp() int64 {
    return m.lastEventUnix.Load()
}

func (m *Metrics) export() string {
    var b strings.Builder
    fmt.Fprintf(&b, "# HELP adl_executor_requests_total Total HTTP requests handled by adl-executor-v2\n")
    fmt.Fprintf(&b, "# TYPE adl_executor_requests_total counter\n")
    fmt.Fprintf(&b, "adl_executor_requests_total %d\n", m.requests.Load())

    fmt.Fprintf(&b, "# HELP adl_executor_commands_total Total commands executed\n")
    fmt.Fprintf(&b, "# TYPE adl_executor_commands_total counter\n")
    fmt.Fprintf(&b, "adl_executor_commands_total %d\n", m.commands.Load())

    fmt.Fprintf(&b, "# HELP adl_executor_diff_operations_total Total diff/apply operations processed\n")
    fmt.Fprintf(&b, "# TYPE adl_executor_diff_operations_total counter\n")
    fmt.Fprintf(&b, "adl_executor_diff_operations_total %d\n", m.diffOps.Load())

    fmt.Fprintf(&b, "# HELP adl_executor_last_event_timestamp_seconds Unix timestamp of last observed event\n")
    fmt.Fprintf(&b, "# TYPE adl_executor_last_event_timestamp_seconds gauge\n")
    fmt.Fprintf(&b, "adl_executor_last_event_timestamp_seconds %d\n", m.lastEventUnix.Load())

    fmt.Fprintf(&b, "# HELP adl_executor_uptime_seconds Service uptime in seconds\n")
    fmt.Fprintf(&b, "# TYPE adl_executor_uptime_seconds gauge\n")
    fmt.Fprintf(&b, "adl_executor_uptime_seconds %.0f\n", m.UptimeSeconds())

    return b.String()
}

func (h *Handler) Metrics(w http.ResponseWriter, _ *http.Request) {
    if h.metrics == nil {
        w.WriteHeader(http.StatusServiceUnavailable)
        _, _ = w.Write([]byte("# metrics not initialized\n"))
        return
    }
    w.Header().Set("Content-Type", "text/plain; version=0.0.4")
    _, _ = w.Write([]byte(h.metrics.export()))
}

func (h *Handler) MetricsCollector() *Metrics {
    return h.metrics
}
