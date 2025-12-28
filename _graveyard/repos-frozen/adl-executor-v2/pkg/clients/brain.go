package clients

import "context"

type BrainClient struct{}

func NewBrainClient() *BrainClient { return &BrainClient{} }

func (c *BrainClient) Notify(ctx context.Context, payload string) error {
    _ = ctx
    _ = payload
    return nil
}
