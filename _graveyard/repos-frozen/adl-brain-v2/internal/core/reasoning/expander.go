package reasoning

import (
	"context"

	"adl-brain-v2/internal/core/taskgraph"
)

// DefaultExpander permite añadir pasos derivados; por ahora retorna el grafo recibido.
type DefaultExpander struct{}

func (DefaultExpander) Expand(_ context.Context, g taskgraph.Graph) (taskgraph.Graph, error) {
	// Placeholder: en el futuro descomponer acciones compuestas.
	return g, nil
}

