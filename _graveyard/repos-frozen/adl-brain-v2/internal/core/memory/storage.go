package memory

import (
	"context"
	"errors"
	"sort"
)

type Storage interface {
    Store(ctx context.Context, key string, value string) error
    Retrieve(ctx context.Context, key string) (string, error)
	Search(ctx context.Context, queryEmbedding []float64) ([]SearchResult, error)
}

type InMemoryStorage struct {
	data       map[string]string
	embeddings map[string][]float64
	embedder   Embedder
}

func NewInMemoryStorage() *InMemoryStorage {
	return &InMemoryStorage{
		data:       map[string]string{},
		embeddings: map[string][]float64{},
		embedder:   DeterministicEmbedder{},
	}
}

func (s *InMemoryStorage) Store(_ context.Context, key string, value string) error {
    s.data[key] = value
	if s.embedder != nil {
		s.embeddings[key] = s.embedder.Embed(value)
	}
    return nil
}

func (s *InMemoryStorage) Retrieve(_ context.Context, key string) (string, error) {
	val, ok := s.data[key]
	if !ok {
		return "", errors.New("key not found")
	}
	return val, nil
}

func (s *InMemoryStorage) Search(_ context.Context, queryEmbedding []float64) ([]SearchResult, error) {
	if queryEmbedding == nil || len(queryEmbedding) == 0 {
		return nil, errors.New("query embedding required")
	}
	results := make([]SearchResult, 0, len(s.embeddings))
	for key, emb := range s.embeddings {
		score := cosineSimilarity(queryEmbedding, emb)
		results = append(results, SearchResult{
			Key:    key,
			Value:  s.data[key],
			Score:  score,
			Vector: emb,
		})
	}
	sort.Slice(results, func(i, j int) bool {
		return results[i].Score > results[j].Score
	})
	return results, nil
}
