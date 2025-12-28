package models

// TraceEntry captura un evento de razonamiento o llamada a executor.
type TraceEntry struct {
	Step   string                 `json:"step"`
	Detail string                 `json:"detail,omitempty"`
	Data   map[string]interface{} `json:"data,omitempty"`
	Error  string                 `json:"error,omitempty"`
	Role   string                 `json:"role,omitempty"`
}

type Trace struct {
	Entries []TraceEntry `json:"entries,omitempty"`
}

