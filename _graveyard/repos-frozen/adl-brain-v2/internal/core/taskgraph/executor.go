package taskgraph

import "context"

type Executor struct{}

func NewExecutor() *Executor {
    return &Executor{}
}

// Execute recorre el grafo usando el scheduler por defecto.
func (e *Executor) Execute(ctx context.Context, g Graph) error {
    if err := g.Validate(); err != nil {
        return err
    }
    sched := NewScheduler()
    for _, n := range sched.Next(g) {
        if err := e.ExecuteNode(ctx, n); err != nil {
            return err
        }
    }
    return nil
}

// ExecuteNode ejecuta una acción de nodo. Stub temporal.
func (e *Executor) ExecuteNode(ctx context.Context, n Node) error {
    _ = ctx
    _ = n
    return nil
}
