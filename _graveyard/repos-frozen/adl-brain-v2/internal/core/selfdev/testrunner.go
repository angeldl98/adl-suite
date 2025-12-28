package selfdev

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"

	"adl-brain-v2/internal/core/executor"
)

type ServiceConfig struct {
	Lint   []string `json:"lint"`
	Test   []string `json:"test"`
	Health []string `json:"health"`
}

type PipelineConfig struct {
	Services map[string]ServiceConfig `json:"services"`
}

type StageResult struct {
	Stage    string `json:"stage"`
	Command  string `json:"command"`
	Success  bool   `json:"success"`
	ExitCode int    `json:"exit_code"`
	Timeout  bool   `json:"timeout"`
	Stdout   string `json:"stdout,omitempty"`
	Stderr   string `json:"stderr,omitempty"`
	Error    string `json:"error,omitempty"`
}

type TestRunner struct {
	workspace  string
	configPath string
	exec       *executor.Client
	config     PipelineConfig
}

func NewTestRunner(workspace string, exec *executor.Client) *TestRunner {
	configPath := filepath.Join(workspace, ".ultradev", "config.yml")
	return &TestRunner{
		workspace:  workspace,
		configPath: configPath,
		exec:       exec,
	}
}

// RunAll carga la config y ejecuta lint->test->health para cada servicio.
func (t *TestRunner) RunAll(ctx context.Context) (map[string][]StageResult, error) {
	results := map[string][]StageResult{}
	if t.exec == nil {
		return results, errors.New("executor client not configured")
	}
	if err := t.loadConfig(); err != nil {
		return results, err
	}
	for svc, cfg := range t.config.Services {
		stageRes := []StageResult{}
		stageRes = append(stageRes, t.runStage(ctx, "lint", cfg.Lint)...)
		stageRes = append(stageRes, t.runStage(ctx, "test", cfg.Test)...)
		stageRes = append(stageRes, t.runStage(ctx, "health", cfg.Health)...)
		results[svc] = stageRes
	}
	return results, nil
}

func (t *TestRunner) loadConfig() error {
	content, err := os.ReadFile(t.configPath)
	if err != nil {
		return err
	}
	var cfg PipelineConfig
	if err := json.Unmarshal(content, &cfg); err != nil {
		return err
	}
	t.config = cfg
	return nil
}

func (t *TestRunner) runStage(ctx context.Context, stage string, cmds []string) []StageResult {
	out := []StageResult{}
	for _, raw := range cmds {
		fields := strings.Fields(raw)
		if len(fields) == 0 {
			continue
		}
		cmd := executor.Command{Cmd: fields[0], Args: fields[1:], TimeoutSec: 20}
		res, err := t.exec.RunCommand(ctx, cmd)
		sr := StageResult{
			Stage:    stage,
			Command:  raw,
			Success:  err == nil && res.ExitCode == 0 && !res.Timeout,
			ExitCode: res.ExitCode,
			Timeout:  res.Timeout,
			Stdout:   res.Stdout,
			Stderr:   res.Stderr,
		}
		if err != nil {
			sr.Error = err.Error()
		}
		out = append(out, sr)
	}
	return out
}

