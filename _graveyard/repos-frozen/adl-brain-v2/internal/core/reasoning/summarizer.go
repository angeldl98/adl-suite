package reasoning

import (
	"context"
	"fmt"
	"strings"

	"adl-brain-v2/internal/core/router"
	"adl-brain-v2/internal/core/taskgraph"
)

// DefaultSummarizer genera un resumen breve de la ejecución.
type DefaultSummarizer struct {
	LLM router.LLMRouter
}

func (s DefaultSummarizer) Summarize(ctx context.Context, g taskgraph.Graph) (string, error) {
	actions := make([]string, 0, len(g.Nodes))
	for _, n := range g.Nodes {
		actions = append(actions, n.Action)
	}
	raw := fmt.Sprintf("completed %d steps: %s", len(g.Nodes), strings.Join(actions, "; "))
	if s.LLM != nil {
		if response, err := s.LLM.Complete(ctx, fmt.Sprintf("Resume brevemente: %s", raw), map[string]interface{}{"mock": true}); err == nil {
			return response, nil
		}
	}
	return raw, nil
}

