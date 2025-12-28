package reasoning

import (
	"context"
	"fmt"
	"strings"

	"adl-brain-v2/internal/core/router"
	"adl-brain-v2/internal/core/taskgraph"
)

// DefaultPlanner genera un grafo mínimo a partir del input.
type DefaultPlanner struct {
	LLM router.LLMRouter
}

func (p DefaultPlanner) Plan(ctx context.Context, input string) (taskgraph.Graph, error) {
	if strings.TrimSpace(input) == "" {
		return taskgraph.Graph{}, fmt.Errorf("input is required")
	}
	// En esta fase usamos un plan determinista: un único nodo describe la acción.
	node := taskgraph.Node{
		ID:     "step-1",
		Action: fmt.Sprintf("analyze:%s", input),
	}

	// Si hay LLM disponible, podemos enriquecer la acción con un resumen breve.
	if p.LLM != nil {
		if summary, err := p.LLM.Complete(ctx, fmt.Sprintf("Resume la tarea: %s", input), map[string]interface{}{"mock": true}); err == nil {
			node.Action = fmt.Sprintf("plan:%s", summary)
		}
	}

	return taskgraph.Graph{Nodes: []taskgraph.Node{node}}, nil
}

