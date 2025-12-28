package models

// CognitiveTrace representa el formato estable para dashboard.
type CognitiveTrace struct {
	ID        string                 `json:"id"`
	Input     string                 `json:"input,omitempty"`
	Reasoning []TraceEntry           `json:"reasoning,omitempty"`
	TaskGraph map[string]interface{} `json:"taskgraph,omitempty"`
	Policy    map[string]interface{} `json:"policy,omitempty"`
	Safety    []string               `json:"safety,omitempty"`
	Executor  interface{}            `json:"executor,omitempty"`
	Memory    map[string]interface{} `json:"memory,omitempty"`
	Reflection string                `json:"reflection,omitempty"`
	Timeline  []map[string]interface{} `json:"timeline,omitempty"`
}

