package taskgraph

import (
    "context"
    "errors"
)

// Pipeline ejecuta el grafo de tareas con trazas paso a paso.
type Pipeline struct {
    executor *Executor
    tracer   Tracer
}

// Tracer registra eventos de ejecución.
type Tracer interface {
    Trace(event string, fields map[string]interface{})
    Error(event string, err error, fields map[string]interface{})
}

func NewPipeline(executor *Executor, tracer Tracer) *Pipeline {
    if executor == nil {
        executor = NewExecutor()
    }
    return &Pipeline{executor: executor, tracer: tracer}
}

// Run ejecuta el grafo en orden del scheduler y propaga errores.
func (p *Pipeline) Run(ctx context.Context, g Graph, scheduler *Scheduler) error {
    if scheduler == nil {
        scheduler = NewScheduler()
    }
    if err := g.Validate(); err != nil {
        return err
    }
    if len(g.Nodes) == 0 {
        return errors.New("graph is empty")
    }

    nodes := scheduler.Next(g)
    for _, n := range nodes {
        if p.tracer != nil {
            p.tracer.Trace("task_start", map[string]interface{}{"id": n.ID, "action": n.Action})
        }
        if err := p.executor.ExecuteNode(ctx, n); err != nil {
            if p.tracer != nil {
                p.tracer.Error("task_error", err, map[string]interface{}{"id": n.ID})
            }
            return err
        }
        if p.tracer != nil {
            p.tracer.Trace("task_end", map[string]interface{}{"id": n.ID})
        }
    }
    return nil
}

