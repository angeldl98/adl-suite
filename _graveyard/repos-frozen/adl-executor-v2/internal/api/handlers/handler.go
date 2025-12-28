package handlers

import (
    "adl-executor-v2/internal/config"
    "adl-executor-v2/internal/core/diff"
    "adl-executor-v2/internal/core/filesystem"
    "adl-executor-v2/internal/core/sandbox"
    "adl-executor-v2/internal/logging"
)

type Handler struct {
    logger    *logging.Logger
    diff      *diff.Engine
    runner    *sandbox.Runner
    validator *filesystem.Validator
    workspace string
    metrics   *Metrics
}

func New(cfg config.Config, logger *logging.Logger) *Handler {
    metrics := NewMetrics()
    allowed := []string{cfg.WorkspaceRoot}
    validator := filesystem.NewValidator(allowed, filesystem.DefaultBlockedPaths())
    return &Handler{
        logger:    logger,
        diff:      diff.NewEngine(validator),
        runner:    sandbox.NewRunner(sandbox.Limits{}, nil),
        validator: validator,
        workspace: cfg.WorkspaceRoot,
        metrics:   metrics,
    }
}
