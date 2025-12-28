package api

import (
    "context"
    "net/http"
    "time"

    "adl-brain-v2/internal/api/handlers"
    "adl-brain-v2/internal/api/middleware"
    "adl-brain-v2/internal/config"
    "adl-brain-v2/internal/logging"
)

type Server struct {
    cfg    config.Config
    logger *logging.Logger
    mux    *http.ServeMux
}

func NewServer(cfg config.Config, logger *logging.Logger) *Server {
    srv := &Server{cfg: cfg, logger: logger}
    srv.mux = srv.routes()
    return srv
}

func (s *Server) routes() *http.ServeMux {
    mux := http.NewServeMux()
    h := handlers.New(s.cfg, s.logger)
    mw := middleware.New(s.logger, h.MetricsCollector())

    mux.Handle("/metrics", mw.Wrap(http.HandlerFunc(h.Metrics)))
    mux.Handle("/health", mw.Wrap(http.HandlerFunc(h.Health)))
    mux.Handle("/tasks", mw.Wrap(http.HandlerFunc(h.Tasks)))
    mux.Handle("/orchestration", mw.Wrap(http.HandlerFunc(h.Orchestration)))
    mux.Handle("/tools/diff_plan", mw.Wrap(http.HandlerFunc(h.ToolsDiffPlan)))
    mux.Handle("/tools/execute", mw.Wrap(http.HandlerFunc(h.ToolsExecute)))
    mux.Handle("/tools/command", mw.Wrap(http.HandlerFunc(h.ToolsCommand)))
    mux.Handle("/tools", mw.Wrap(http.HandlerFunc(h.Tools)))
    mux.Handle("/cognitive/orchestrate", mw.Wrap(http.HandlerFunc(h.CognitiveOrchestrate)))
    mux.Handle("/cognitive/trace/", mw.Wrap(http.HandlerFunc(h.CognitiveTrace)))
    mux.Handle("/cognitive/memory", mw.Wrap(http.HandlerFunc(h.CognitiveMemory)))
    mux.Handle("/cognitive/catalog", mw.Wrap(http.HandlerFunc(h.CognitiveCatalog)))
    mux.Handle("/selfdev/apply_dev", mw.Wrap(http.HandlerFunc(h.SelfDevApplyDev)))
    mux.Handle("/selfdev/fix_run", mw.Wrap(http.HandlerFunc(h.SelfDevFixRun)))

    return mux
}

func (s *Server) Start(ctx context.Context) error {
    if err := config.Validate(s.cfg); err != nil {
        return err
    }

    srv := &http.Server{
        Addr:         s.cfg.Address(),
        Handler:      s.mux,
        ReadTimeout:  s.cfg.ReadTimeout,
        WriteTimeout: s.cfg.WriteTimeout,
    }

    go func() {
        <-ctx.Done()
        shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
        defer cancel()
        _ = srv.Shutdown(shutdownCtx)
    }()

    s.logger.Info("starting adl-brain-v2 server", map[string]interface{}{"addr": s.cfg.Address()})
    if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
        return err
    }
    return nil
}

func (s *Server) Handler() http.Handler {
    return s.mux
}
