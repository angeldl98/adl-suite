package memory

import (
	"crypto/sha256"
	"encoding/binary"
	"math"
)

// Embedder genera embeddings para textos.
type Embedder interface {
	Embed(text string) []float64
}

// DeterministicEmbedder produce embeddings reproducibles a partir de SHA256.
type DeterministicEmbedder struct{}

func (DeterministicEmbedder) Embed(text string) []float64 {
	hash := sha256.Sum256([]byte(text))
	const dims = 8
	out := make([]float64, dims)
	for i := 0; i < dims; i++ {
		segment := hash[i*4 : (i+1)*4]
		out[i] = float64(int32(binary.BigEndian.Uint32(segment))) / math.MaxInt32
	}
	return out
}

// SearchResult representa un resultado de similitud.
type SearchResult struct {
	Key    string   `json:"key"`
	Value  string   `json:"value"`
	Score  float64  `json:"score"`
	Vector []float64`json:"vector"`
}

func cosineSimilarity(a, b []float64) float64 {
	if len(a) == 0 || len(b) == 0 || len(a) != len(b) {
		return 0
	}
	var dot, normA, normB float64
	for i := range a {
		dot += a[i] * b[i]
		normA += a[i] * a[i]
		normB += b[i] * b[i]
	}
	if normA == 0 || normB == 0 {
		return 0
	}
	return dot / (math.Sqrt(normA) * math.Sqrt(normB))
}

