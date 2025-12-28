package workflow

import "context"

type Planner struct{}

func NewPlanner() *Planner { return &Planner{} }

func (p *Planner) Plan(ctx context.Context, request string) (string, error) {
    _ = ctx
    return request, nil
}
