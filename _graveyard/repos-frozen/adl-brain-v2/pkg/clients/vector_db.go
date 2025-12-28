package clients

import "context"

// VectorDBClient define la interfaz esperada para conectores vectoriales externos.
type VectorDBClient interface {
	Upsert(ctx context.Context, key string, vector []float64, payload map[string]interface{}) error
	Search(ctx context.Context, vector []float64, limit int) ([]SearchResult, error)
}

type SearchResult struct {
	Key    string
	Score  float64
	Payload map[string]interface{}
}
