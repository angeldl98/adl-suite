package memory

import "context"

type Retriever struct {
    storage Storage
}

func NewRetriever(storage Storage) *Retriever {
    return &Retriever{storage: storage}
}

func (r *Retriever) Get(ctx context.Context, key string) (string, error) {
    return r.storage.Retrieve(ctx, key)
}
