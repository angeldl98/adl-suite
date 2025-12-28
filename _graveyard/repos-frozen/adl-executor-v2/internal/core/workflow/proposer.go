package workflow

import "context"

type Proposer struct{}

func NewProposer() *Proposer { return &Proposer{} }

func (p *Proposer) Propose(ctx context.Context, plan string) (string, error) {
    _ = ctx
    return plan, nil
}
