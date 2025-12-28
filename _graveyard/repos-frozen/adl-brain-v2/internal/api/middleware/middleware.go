package middleware

import "net/http"

type Middleware struct {
    logger  Logger
    metrics Metrics
}

type Logger interface {
    Info(msg string, fields map[string]interface{})
    Error(msg string, err error, fields map[string]interface{})
}

type Metrics interface {
    RecordRequest()
    RecordEvent()
}

func New(logger Logger, metrics Metrics) *Middleware {
    return &Middleware{logger: logger, metrics: metrics}
}

func (m *Middleware) Wrap(next http.Handler) http.Handler {
    return m.Logging(m.Recovery(next))
}
