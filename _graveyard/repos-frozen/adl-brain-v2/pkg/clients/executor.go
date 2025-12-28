package clients

import "context"

type ExecutorClient struct{}

func NewExecutorClient() *ExecutorClient {
    return &ExecutorClient{}
}

func (c *ExecutorClient) RunPlan(ctx context.Context, plan string) error {
    _ = ctx
    _ = plan
    return nil
}
