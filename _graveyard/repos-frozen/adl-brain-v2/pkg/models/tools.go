package models

type FileOperation struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}

type DiffPlanRequest struct {
	Operations []FileOperation `json:"operations"`
}

type DiffApplyRequest struct {
	Operations []FileOperation `json:"operations"`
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

type Command struct {
	Cmd        string   `json:"cmd"`
	Args       []string `json:"args,omitempty"`
	TimeoutSec int      `json:"timeout_sec,omitempty"`
}

type CommandResponse struct {
	Status string         `json:"status"`
	Result CommandResult  `json:"result"`
}

type CommandResult struct {
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
	ExitCode int    `json:"exit_code"`
	Timeout  bool   `json:"timeout"`
}

