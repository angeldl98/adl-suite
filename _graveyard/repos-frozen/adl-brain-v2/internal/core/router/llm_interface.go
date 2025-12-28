package router

import "context"

// LLMRouter define una abstracción mínima para completions.
type LLMRouter interface {
	Complete(ctx context.Context, prompt string, options map[string]interface{}) (string, error)
}

