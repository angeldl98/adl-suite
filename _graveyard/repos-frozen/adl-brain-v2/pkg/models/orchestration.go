package models

// OrchestrationRequest permite ejecutar un grafo existente o generar uno a partir de input.
type OrchestrationRequest struct {
	Input       string         `json:"input,omitempty"`
	Graph       Graph          `json:"graph,omitempty"`
	Operations  []FileOperation `json:"operations,omitempty"`
	Apply       bool           `json:"apply,omitempty"`
	Command     *Command       `json:"command,omitempty"`
	Tags        []string       `json:"tags,omitempty"`
}

type OrchestrationResponse struct {
	Status  string                   `json:"status"`
	Summary string                   `json:"summary,omitempty"`
	Trace   []map[string]interface{} `json:"trace,omitempty"`
	Graph   Graph                    `json:"graph,omitempty"`
	Policy  map[string]interface{}   `json:"policy,omitempty"`
	Safety  []string                 `json:"safety_warnings,omitempty"`
	Memory  map[string]interface{}   `json:"memory,omitempty"`
	Reflection string                `json:"reflection,omitempty"`
}
