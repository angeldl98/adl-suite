package taskgraph

type Scheduler struct{}

func NewScheduler() *Scheduler {
    return &Scheduler{}
}

func (s *Scheduler) Next(graph Graph) []Node {
    // Simplificación: devuelve en orden de declaración.
    return graph.Nodes
}
