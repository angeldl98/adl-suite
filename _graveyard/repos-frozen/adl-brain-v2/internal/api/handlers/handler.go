package handlers

import (
    "path/filepath"

    "adl-brain-v2/internal/config"
    "adl-brain-v2/internal/core/executor"
    "adl-brain-v2/internal/core/memory"
    "adl-brain-v2/internal/core/observability"
    "adl-brain-v2/internal/core/policy"
    "adl-brain-v2/internal/core/reasoning"
    "adl-brain-v2/internal/core/router"
    "adl-brain-v2/internal/core/selfdev"
    "adl-brain-v2/internal/core/safety"
    "adl-brain-v2/internal/core/taskgraph"
    "adl-brain-v2/internal/logging"
)

type Handler struct {
    logger    *logging.Logger
    reasoner  *reasoning.Reasoner
    pipeline  *taskgraph.Pipeline
    exec      *executor.Client
    policy    *policy.Engine
    safety    *safety.Reviewer
    longterm  *memory.LongTermMemory
    obs       *observability.Client
    testrun   *selfdev.TestRunner
    workspace string
    metrics   *Metrics
}

func New(cfg config.Config, logger *logging.Logger) *Handler {
    metrics := NewMetrics()
    mem := memory.NewInMemoryStorage()
    openai := router.NewOpenAIProvider(cfg.OpenAI)
    reasoner := reasoning.New(cfg, openai, mem, nil, logger)
    pipeline := taskgraph.NewPipeline(taskgraph.NewExecutor(), nil)
    longtermPath := filepath.Join(cfg.WorkspaceRoot, "brain", "memory", "longterm.json")
    execClient := executor.NewClient(cfg.Executor, cfg.WorkspaceRoot)
    testRunner := selfdev.NewTestRunner(cfg.WorkspaceRoot, execClient)
    return &Handler{
        logger:    logger,
        reasoner:  reasoner,
        pipeline:  pipeline,
        exec:      execClient,
        policy:    policy.New(),
        safety:    safety.New(),
        longterm:  memory.NewLongTerm(longtermPath),
        obs:       observability.New(cfg.Observability),
        testrun:   testRunner,
        workspace: cfg.WorkspaceRoot,
        metrics:   metrics,
    }
}
