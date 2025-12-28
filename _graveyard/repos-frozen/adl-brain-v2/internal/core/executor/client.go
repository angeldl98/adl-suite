package executor

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"adl-brain-v2/internal/config"
)

// Client encapsula las llamadas HTTP hacia adl-executor-v2 usando rol brain.
type Client struct {
	baseURL    string
	httpClient *http.Client
	workspace  string
}

type FileOperation struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}

type DiffRequest struct {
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

type Command struct {
	Cmd        string   `json:"cmd"`
	Args       []string `json:"args,omitempty"`
	TimeoutSec int      `json:"timeout_sec,omitempty"`
}

type CommandResult struct {
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
	ExitCode int    `json:"exit_code"`
	Timeout  bool   `json:"timeout"`
}

type ApplyDevTrace struct {
	AppliedOps  []string `json:"applied_ops"`
	SkippedOps  []string `json:"skipped_ops"`
	BackupPaths []string `json:"backup_paths"`
	Warnings    []string `json:"warnings"`
	Errors      []string `json:"errors"`
}

type ApplyDevResponse struct {
	Status string           `json:"status"`
	Diffs  []FileDiff       `json:"diffs,omitempty"`
	Trace  ApplyDevTrace    `json:"trace"`
}

func NewClient(cfg config.Executor, workspaceRoot string) *Client {
	timeout := cfg.Timeout
	if timeout == 0 {
		timeout = 20 * time.Second
	}
	return &Client{
		baseURL: cfg.URL,
		httpClient: &http.Client{
			Timeout: timeout,
		},
		workspace: workspaceRoot,
	}
}

func (c *Client) ProposeChanges(ctx context.Context, ops []FileOperation) (DiffResponse, error) {
	req := DiffRequest{Operations: ops}
	var out DiffResponse
	if err := c.do(ctx, http.MethodPost, "/diff", req, &out); err != nil {
		return DiffResponse{}, err
	}
	return out, nil
}

func (c *Client) ApplyChanges(ctx context.Context, ops []FileOperation) (DiffResponse, error) {
	req := DiffRequest{Operations: ops, Apply: true}
	var out DiffResponse
	if err := c.do(ctx, http.MethodPost, "/diff", req, &out); err != nil {
		return DiffResponse{}, err
	}
	return out, nil
}

func (c *Client) RunCommand(ctx context.Context, cmd Command) (CommandResult, error) {
	var out CommandResult
	if err := c.do(ctx, http.MethodPost, "/command", cmd, &out); err != nil {
		return CommandResult{}, err
	}
	return out, nil
}

func (c *Client) ApplyChangesDev(ctx context.Context, ops []FileOperation) (ApplyDevResponse, error) {
	req := DiffRequest{Operations: ops}
	var out ApplyDevResponse
	if err := c.do(ctx, http.MethodPost, "/apply_dev", req, &out); err != nil {
		return ApplyDevResponse{}, err
	}
	return out, nil
}

// ValidatePath realiza prevalidación local básica; la validación dura la aplica executor.
func (c *Client) ValidatePath(path string) error {
	if c.workspace == "" {
		return fmt.Errorf("workspace not configured")
	}
	for _, blocked := range hardBlockedPaths() {
		if within(blocked, path) {
			return fmt.Errorf("path blocked by policy: %s", path)
		}
	}
	for _, allowed := range allowedPaths(c.workspace) {
		if within(allowed, path) {
			return nil
		}
	}
	return fmt.Errorf("path not in allowlist: %s", path)
}

func (c *Client) do(ctx context.Context, method, path string, payload interface{}, out interface{}) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-ADL-ROLE", "brain")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("executor http status %d", resp.StatusCode)
	}
	if out == nil {
		return nil
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

// allowlist/banned local (coincide con executor).
func allowedPaths(workspace string) []string {
	if workspace == "" {
		return nil
	}
	return []string{workspace}
}

func hardBlockedPaths() []string {
	return []string{
		"/opt/adl-suite/core-metrics",
		"/opt/adl-suite/core-tracing",
		"/opt/adl-suite/core-autoscaler",
		"/opt/adl-suite/agent",
		"/opt/adl-suite/core-insights",
		"/opt/adl-suite/dashboard/operations",
		"/bin", "/boot", "/dev", "/etc", "/lib", "/lib64",
		"/proc", "/root", "/run", "/sys", "/usr", "/var",
	}
}

func within(base, target string) bool {
	if base == "" || target == "" {
		return false
	}
	if target == base {
		return true
	}
	if len(target) > len(base) && target[:len(base)] == base {
		// asegurar límite de directorio
		if target[len(base)] == '/' {
			return true
		}
	}
	return false
}

