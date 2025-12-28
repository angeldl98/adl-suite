package workflow

import "context"

type Applier struct{}

func NewApplier() *Applier { return &Applier{} }

func (a *Applier) Apply(ctx context.Context, proposal string) (string, error) {
    _ = ctx
    return proposal, nil
}
