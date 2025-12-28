package policy

import (
	"fmt"
	"strings"
)

// Engine aplica reglas de política antes de invocar executor.
type Engine struct {
	allowApply bool
}

type Decision struct {
	Allowed bool
	Reason  string
}

type FileOperation struct {
	Path string
}

type Command struct {
	Cmd string
}

func New() *Engine {
	return &Engine{allowApply: true}
}

// ValidateOperations evalúa paths y acción (propose/apply).
func (e *Engine) ValidateOperations(ops []FileOperation, apply bool) Decision {
	for _, op := range ops {
		if reason := denyPath(op.Path); reason != "" {
			return Decision{Allowed: false, Reason: reason}
		}
		if reason := forbidDomains(op.Path); reason != "" {
			return Decision{Allowed: false, Reason: reason}
		}
		if reason := projectScope(op.Path); reason != "" {
			return Decision{Allowed: false, Reason: reason}
		}
		if strings.Contains(op.Path, "docker-compose") || strings.Contains(op.Path, "nginx") {
			return Decision{Allowed: false, Reason: "policy violation: infra files not allowed"}
		}
	}
	if apply && !e.allowApply {
		return Decision{Allowed: false, Reason: "policy violation: apply not permitted"}
	}
	return Decision{Allowed: true}
}

func (e *Engine) ValidateCommand(cmd Command) Decision {
	if cmd.Cmd == "" {
		return Decision{Allowed: false, Reason: "empty command"}
	}
	if contains(cmd.Cmd, []string{"rm", "shutdown", "reboot"}) {
		return Decision{Allowed: false, Reason: "policy violation: dangerous command"}
	}
	return Decision{Allowed: true}
}

func denyPath(path string) string {
	if path == "" {
		return "policy violation: empty path"
	}
	// Phase 3–7 guard
	if contains(path, []string{"Phase3", "Phase4", "Phase5", "Phase6", "Phase7"}) {
		return "policy violation: phase 3-7 blocked"
	}
	// System folders
	if prefixMatch(path, []string{"/bin", "/boot", "/dev", "/etc", "/lib", "/lib64", "/proc", "/root", "/run", "/sys", "/usr", "/var"}) {
		return "policy violation: system path blocked"
	}
	return ""
}

func forbidDomains(path string) string {
	if contains(path, []string{"core-auth", "adl-gateway", "gateway", "core-authentication"}) {
		return "policy violation: forbidden domain (auth/gateway)"
	}
	return ""
}

func projectScope(path string) string {
	// Brain editable: internal/core, internal/api
	if strings.Contains(path, "adl-brain-v2") {
		if strings.Contains(path, "/internal/core/") || strings.Contains(path, "/internal/api/") {
			return ""
		}
		return "policy violation: brain edits limited to internal/core and internal/api"
	}
	// Executor editable: restrict to internal/core and internal/api
	if strings.Contains(path, "adl-executor-v2") {
		if strings.Contains(path, "/internal/core/") || strings.Contains(path, "/internal/api/") {
			return ""
		}
		return "policy violation: executor edits limited to internal/core and internal/api"
	}
	// Sandbox allowed
	if strings.Contains(path, "/sandbox/") {
		return ""
	}
	return "policy violation: path outside allowed projects"
}

func prefixMatch(path string, prefixes []string) bool {
	for _, p := range prefixes {
		if strings.HasPrefix(path, p) {
			return true
		}
	}
	return false
}

func contains(path string, needles []string) bool {
	for _, n := range needles {
		if strings.Contains(path, n) {
			return true
		}
	}
	return false
}

func (d Decision) ErrorIfDenied() error {
	if d.Allowed {
		return nil
	}
	return fmt.Errorf(d.Reason)
}

