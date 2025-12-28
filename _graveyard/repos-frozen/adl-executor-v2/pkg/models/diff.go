package models

type DiffRequest struct {
	BasePath   string          `json:"base_path,omitempty"`
	Operations []FileOperation `json:"operations"`
	Apply      bool            `json:"apply,omitempty"`
}

type FileDiff struct {
	Path      string `json:"path"`
	Operation string `json:"operation"`
	Patch     string `json:"patch"`
}

type DiffResponse struct {
	Status string     `json:"status"`
	Diffs  []FileDiff `json:"diffs,omitempty"`
}
