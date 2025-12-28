package reasoning

import (
	"context"

	"adl-brain-v2/internal/core/taskgraph"
	"adl-brain-v2/internal/logging"
)

// DefaultRecovery registra el error y permite futuras estrategias de rollback.
type DefaultRecovery struct {
	Logger *logging.Logger
}

func (r DefaultRecovery) OnError(_ context.Context, g taskgraph.Graph, err error) error {
	if r.Logger != nil {
		r.Logger.Error("reasoner_error", err, map[string]interface{}{"nodes": len(g.Nodes)})
	}
	// Hook de rollback futuro.
	return err
}

