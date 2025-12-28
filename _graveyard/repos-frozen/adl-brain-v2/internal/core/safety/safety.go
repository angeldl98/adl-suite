package safety

import (
	"fmt"
	"strings"

	"adl-brain-v2/internal/core/executor"
)

// ReviewResult contiene advertencias o bloqueos previo a enviar al executor.
type ReviewResult struct {
	Allowed   bool
	Warnings  []string
	HighRisk  bool
	Reason    string
}

type Reviewer struct{}

func New() *Reviewer { return &Reviewer{} }

// ReviewOperations ejecuta heurísticas simples sobre las operaciones.
func (r *Reviewer) ReviewOperations(ops []executor.FileOperation, apply bool) ReviewResult {
	warnings := []string{}

	for _, op := range ops {
		if strings.Contains(op.Path, "/vendor/") || strings.Contains(op.Path, "/tmp/") {
			warnings = append(warnings, "potential security breach: suspicious path")
		}
		if strings.Contains(op.Content, "rm -rf") {
			return ReviewResult{Allowed: false, Reason: "dangerous pattern detected (rm -rf)"}
		}
		if strings.HasSuffix(op.Path, "/") {
			warnings = append(warnings, "high-risk change: directory target")
		}
		if strings.Contains(op.Path, "..") {
			return ReviewResult{Allowed: false, Reason: "dangerous path traversal"}
		}
		if len(op.Content) > 50000 {
			warnings = append(warnings, "high-risk change: large content patch")
		}
	}

	if apply && len(ops) > 5 {
		warnings = append(warnings, "requires confirmation (future): bulk apply")
	}

	return ReviewResult{
		Allowed:  true,
		Warnings: warnings,
		HighRisk: len(warnings) > 0,
	}
}

func (r *Reviewer) ReviewCommand(cmd executor.Command) ReviewResult {
	if strings.Contains(cmd.Cmd, "rm") {
		return ReviewResult{Allowed: false, Reason: "dangerous command"}
	}
	if len(cmd.Args) > 3 {
		return ReviewResult{Allowed: true, Warnings: []string{"high-risk change: many args"}, HighRisk: true}
	}
	return ReviewResult{Allowed: true}
}

func (res ReviewResult) ErrorIfDenied() error {
	if res.Allowed {
		return nil
	}
	if res.Reason == "" {
		res.Reason = "safety review denied"
	}
	return fmt.Errorf(res.Reason)
}

