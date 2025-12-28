package reasoning

import (
	"context"
	"fmt"

	"adl-brain-v2/internal/config"
	"adl-brain-v2/internal/core/executor"
	"adl-brain-v2/internal/core/memory"
	"adl-brain-v2/internal/core/policy"
	"adl-brain-v2/internal/core/router"
	"adl-brain-v2/internal/core/safety"
	"adl-brain-v2/internal/core/taskgraph"
	"adl-brain-v2/internal/logging"
	"adl-brain-v2/internal/models"
	pkgmodels "adl-brain-v2/pkg/models"
)

type Reasoner struct {
	planner    Planner
	expander   Expander
	summarizer Summarizer
	recovery   Recovery
	executor   *taskgraph.Executor
	logger     *logging.Logger
	llm        router.LLMRouter
	memory     memory.Storage
	execClient *executor.Client
	policy     *policy.Engine
	safety     *safety.Reviewer
	longterm   *memory.LongTermMemory
}

type Planner interface {
	Plan(ctx context.Context, input string) (taskgraph.Graph, error)
}

type Expander interface {
	Expand(ctx context.Context, g taskgraph.Graph) (taskgraph.Graph, error)
}

type Summarizer interface {
	Summarize(ctx context.Context, g taskgraph.Graph) (string, error)
}

type Recovery interface {
	OnError(ctx context.Context, g taskgraph.Graph, err error) error
}

type TraceEvent struct {
	Event  string                 `json:"event"`
	Fields map[string]interface{} `json:"fields,omitempty"`
	Timestamp string              `json:"timestamp,omitempty"`
}

type Result struct {
	Graph      taskgraph.Graph   `json:"graph"`
	Summary    string            `json:"summary"`
	Trace      []TraceEvent      `json:"trace"`
	Structured []models.TraceEntry `json:"structured,omitempty"`
	SafetyWarnings []string      `json:"safety_warnings,omitempty"`
	MemoryStats    map[string]interface{} `json:"memory_stats,omitempty"`
	Reflection     string        `json:"reflection,omitempty"`
	Policy         map[string]interface{} `json:"policy,omitempty"`
	ExecutorInfo   interface{}    `json:"executor,omitempty"`
	ID             string         `json:"id,omitempty"`
	Timeline       []map[string]interface{} `json:"timeline,omitempty"`
	RawTrace       []TraceEvent   `json:"raw_trace,omitempty"`
}

func New(cfg config.Config, llm router.LLMRouter, mem memory.Storage, exec *taskgraph.Executor, logger *logging.Logger) *Reasoner {
	if exec == nil {
		exec = taskgraph.NewExecutor()
	}
	if logger == nil {
		logger = logging.New()
	}
	longterm := memory.NewLongTerm("/opt/adl-suite/adl-brain-v2/configs/longterm.json")
	return &Reasoner{
		planner:    DefaultPlanner{LLM: llm},
		expander:   DefaultExpander{},
		summarizer: DefaultSummarizer{LLM: llm},
		recovery:   DefaultRecovery{Logger: logger},
		executor:   exec,
		logger:     logger,
		llm:        llm,
		memory:     mem,
		execClient: executor.NewClient(cfg.Executor),
		policy:     policy.New(),
		safety:     safety.New(),
		longterm:   longterm,
	}
}

// Orchestrate ejecuta el pipeline completo input → plan → expand → execute → summarize.
func (r *Reasoner) Orchestrate(ctx context.Context, input string) (Result, error) {
	return r.OrchestrateRequest(ctx, pkgmodels.OrchestrationRequest{Input: input})
}

// OrchestrateRequest acepta un request enriquecido con operaciones y comandos.
func (r *Reasoner) OrchestrateRequest(ctx context.Context, req pkgmodels.OrchestrationRequest) (Result, error) {
	trace := make([]models.TraceEntry, 0, 8)
	safetyNotes := []string{}
	policyInfo := map[string]interface{}{}
	add := func(step, detail string, data map[string]interface{}, err error) {
		entry := models.TraceEntry{Step: step, Detail: detail, Data: data}
		if err != nil {
			entry.Error = err.Error()
		}
		trace = append(trace, entry)
		r.logEvent(step, detail, err)
	}

	graph, err := r.planner.Plan(ctx, req.Input)
	add("plan", "generated graph", map[string]interface{}{"nodes": len(graph.Nodes)}, err)
	if err != nil {
		return Result{Structured: trace}, err
	}

	graph, err = r.expander.Expand(ctx, graph)
	add("expand", "expanded graph", map[string]interface{}{"nodes": len(graph.Nodes)}, err)
	if err != nil {
		return Result{Structured: trace}, err
	}

	taskTracer := newMemoryTracer(r.logger)
	pipeline := taskgraph.NewPipeline(taskgraph.NewExecutor(), taskTracer)
	if err := pipeline.Run(ctx, graph, nil); err != nil {
		_ = r.recovery.OnError(ctx, graph, err)
		add("execute", "taskgraph execution failed", nil, err)
		return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
	}
	add("execute", "taskgraph executed", map[string]interface{}{"nodes": len(graph.Nodes)}, nil)

	// Opcional: interacción con executor para diffs.
	if len(req.Operations) > 0 && r.execClient != nil {
		ops := make([]executor.FileOperation, 0, len(req.Operations))
		for _, op := range req.Operations {
			if dec := r.policy.ValidateOperations([]policy.FileOperation{{Path: op.Path}}, req.Apply); !dec.Allowed {
				add("policy", "denied", map[string]interface{}{"path": op.Path}, fmt.Errorf(dec.Reason))
				return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, dec.ErrorIfDenied()
			}
			policyInfo["ops"] = "allowed"
			if err := r.execClient.ValidatePath(op.Path); err != nil {
				add("validate_path", "denied", map[string]interface{}{"path": op.Path}, err)
				return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
			}
			ops = append(ops, executor.FileOperation{Path: op.Path, Content: op.Content})
		}
		review := r.safety.ReviewOperations(ops, req.Apply)
		if err := review.ErrorIfDenied(); err != nil {
			add("safety", "denied", map[string]interface{}{"warnings": review.Warnings}, err)
			return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
		}
		if len(review.Warnings) > 0 {
			add("safety", "warnings", map[string]interface{}{"warnings": review.Warnings}, nil)
			safetyNotes = append(safetyNotes, review.Warnings...)
		}

		diffResp, err := r.execClient.ProposeChanges(ctx, ops)
		add("executor_diff", "proposed changes", map[string]interface{}{"diffs": diffResp.Diffs}, err)
		if err != nil {
			return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
		}
		result.ExecutorInfo = diffResp
		if req.Apply {
			applyResp, err := r.execClient.ApplyChanges(ctx, ops)
			add("executor_apply", "applied changes", map[string]interface{}{"diffs": applyResp.Diffs}, err)
			if err != nil {
				return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
			}
			result.ExecutorInfo = applyResp
		}
	}

	if req.Command != nil && r.execClient != nil {
		cmd := executor.Command{
			Cmd:        req.Command.Cmd,
			Args:       req.Command.Args,
			TimeoutSec: req.Command.TimeoutSec,
		}
		if dec := r.policy.ValidateCommand(policy.Command{Cmd: cmd.Cmd}); !dec.Allowed {
			add("policy", "command denied", map[string]interface{}{"cmd": cmd.Cmd}, dec.ErrorIfDenied())
			return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, dec.ErrorIfDenied()
		}
		policyInfo["command"] = "allowed"
		if rev := r.safety.ReviewCommand(cmd); !rev.Allowed {
			add("safety", "command denied", map[string]interface{}{"cmd": cmd.Cmd}, fmt.Errorf(rev.Reason))
			return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, fmt.Errorf(rev.Reason)
		}
		if len(rev.Warnings) > 0 {
			safetyNotes = append(safetyNotes, rev.Warnings...)
		}

		cmdResult, err := r.execClient.RunCommand(ctx, cmd)
		add("executor_command", "command executed", map[string]interface{}{
			"stdout": cmdResult.Stdout, "stderr": cmdResult.Stderr, "exit_code": cmdResult.ExitCode, "timeout": cmdResult.Timeout,
		}, err)
		if err != nil {
			return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
		}
		result.ExecutorInfo = cmdResult
	}

	summary, err := r.summarizer.Summarize(ctx, graph)
	add("summarize", "summary generated", map[string]interface{}{"summary": summary}, err)
	if err != nil {
		return Result{Graph: graph, Trace: taskTracer.Events(), Structured: trace}, err
	}
	reflection := fmt.Sprintf("reflection: %s (nodes=%d)", summary, len(graph.Nodes))
	traceID, _ := r.longterm.AddTrace(ctx, memory.TraceRecord{
		Summary:    reflection,
		Trace:      map[string]interface{}{"structured": trace, "raw": taskTracer.Events()},
		Reflection: reflection,
		Timeline:   toTimeline(taskTracer.Events()),
		Policy:     policyInfo,
		Safety:     safetyNotes,
		Executor:   result.ExecutorInfo,
		Memory:     memStats,
		Input:      req.Input,
		Tags:       req.Tags,
	})
	result.ID = traceID
	add("reflection", "stored reflection", map[string]interface{}{"summary": reflection}, nil)

	memStats := r.longterm.Stats()
	add("memory", "longterm stats", memStats, nil)

	return Result{
		Graph:      graph,
		Summary:    summary,
		Trace:      taskTracer.Events(),
		Structured: trace,
		SafetyWarnings: safetyNotes,
		MemoryStats: memStats,
		Reflection: reflection,
		Policy: policyInfo,
		ExecutorInfo: result.ExecutorInfo,
		ID: traceID,
		Timeline: toTimeline(taskTracer.Events()),
		RawTrace: taskTracer.Events(),
	}, nil
}

// ExecuteGraph permite ejecutar un grafo ya armado con trazas.
func (r *Reasoner) ExecuteGraph(ctx context.Context, g taskgraph.Graph) (Result, error) {
	if err := g.Validate(); err != nil {
		return Result{}, err
	}
	tracer := newMemoryTracer(r.logger)
	pipeline := taskgraph.NewPipeline(r.executor, tracer)
	if err := pipeline.Run(ctx, g, nil); err != nil {
		_ = r.recovery.OnError(ctx, g, err)
		return Result{Graph: g, Trace: tracer.Events()}, err
	}
	summary, err := r.summarizer.Summarize(ctx, g)
	if err != nil {
		return Result{Graph: g, Trace: tracer.Events()}, err
	}
	return Result{Graph: g, Summary: summary, Trace: tracer.Events()}, nil
}

// newMemoryTracer conecta el tracer del taskgraph con el logger y guarda eventos.
func newMemoryTracer(logger *logging.Logger) *memoryTracer {
	return &memoryTracer{
		logger: logger,
		events: []TraceEvent{},
	}
}

type memoryTracer struct {
	logger *logging.Logger
	events []TraceEvent
}

func (t *memoryTracer) Trace(event string, fields map[string]interface{}) {
	t.events = append(t.events, TraceEvent{Event: event, Fields: fields, Timestamp: time.Now().UTC().Format(time.RFC3339)})
	if t.logger != nil {
		fieldsCopy := map[string]interface{}{}
		for k, v := range fields {
			fieldsCopy[k] = v
		}
		fieldsCopy["type"] = "brain"
		fieldsCopy["phase"] = event
		t.logger.Info(fmt.Sprintf("trace:%s", event), fieldsCopy)
	}
}

func (t *memoryTracer) Error(event string, err error, fields map[string]interface{}) {
	t.events = append(t.events, TraceEvent{Event: event, Fields: fields, Timestamp: time.Now().UTC().Format(time.RFC3339)})
	if t.logger != nil {
		fieldsCopy := map[string]interface{}{}
		for k, v := range fields {
			fieldsCopy[k] = v
		}
		fieldsCopy["type"] = "brain"
		fieldsCopy["phase"] = event
		t.logger.Error(fmt.Sprintf("trace:%s", event), err, fieldsCopy)
	}
}

func (r *Reasoner) logEvent(phase, message string, err error) {
	if r.logger == nil {
		return
	}
	fields := map[string]interface{}{
		"type":    "brain",
		"phase":   phase,
		"message": message,
	}
	if err != nil {
		r.logger.Error("brain_event", err, fields)
	} else {
		r.logger.Info("brain_event", fields)
	}
}

func (t *memoryTracer) Events() []TraceEvent {
	return t.events
}

func toTimeline(events []TraceEvent) []map[string]interface{} {
	out := make([]map[string]interface{}, 0, len(events))
	for _, e := range events {
		out = append(out, map[string]interface{}{
			"event":     e.Event,
			"fields":    e.Fields,
			"timestamp": e.Timestamp,
		})
	}
	return out
}

