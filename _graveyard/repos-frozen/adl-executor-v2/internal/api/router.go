package api

import (
    "context"
    "net/http"
    "time"

    "adl-executor-v2/internal/api/handlers"
    "adl-executor-v2/internal/api/middleware"
    "adl-executor-v2/internal/config"
    "adl-executor-v2/internal/logging"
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
	mux.Handle("/file_ops", mw.Wrap(http.HandlerFunc(h.FileOps)))
	mux.Handle("/diff", mw.Wrap(mw.Require("plan.read", http.HandlerFunc(h.Diff))))
	mux.Handle("/command", mw.Wrap(mw.Require("exec.run", http.HandlerFunc(h.Command))))
	mux.Handle("/plan", mw.Wrap(mw.Require("plan.write", http.HandlerFunc(h.Plan))))
	mux.Handle("/apply_dev", mw.Wrap(mw.Require("plan.write", http.HandlerFunc(h.ApplyDev))))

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

    s.logger.Info("starting adl-executor-v2 server", map[string]interface{}{"addr": s.cfg.Address()})
    if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
        return err
    }
    return nil
}

func (s *Server) Handler() http.Handler {
    return s.mux
}
