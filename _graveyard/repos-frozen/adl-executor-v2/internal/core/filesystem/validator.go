package filesystem

import (
    "os"
    "path/filepath"
    "strings"
)

// Validator aplica lista de permitidos y bloqueados con chequeo de prefijo seguro.
type Validator struct {
    allowed []string
    blocked []string
}

func NewValidator(allowed, blocked []string) *Validator {
    return &Validator{
        allowed: cleanList(allowed),
        blocked: cleanList(blocked),
    }
}

func cleanList(in []string) []string {
    out := make([]string, 0, len(in))
    for _, p := range in {
        if p == "" {
            continue
        }
        out = append(out, filepath.Clean(p))
    }
    return out
}

// pathWithin verifica si target está dentro de base (prefijo de directorio).
func pathWithin(base, target string) bool {
    base = filepath.Clean(base)
    target = filepath.Clean(target)
    if base == target {
        return true
    }
    return strings.HasPrefix(target, base+string(filepath.Separator))
}

// IsAllowed aplica bloqueo explícito y luego verifica inclusión en allowlist.
func (v *Validator) IsAllowed(path string) bool {
    clean := filepath.Clean(path)
    for _, b := range v.blocked {
        if pathWithin(b, clean) {
            return false
        }
    }
    for _, a := range v.allowed {
        if pathWithin(a, clean) {
            return true
        }
    }
    return false
}

// DefaultBlockedPaths incluye Phase 3–7 y paths de sistema.
func DefaultBlockedPaths() []string {
    return []string{
        "/opt/adl-suite/core-metrics",
        "/opt/adl-suite/core-tracing",
        "/opt/adl-suite/core-autoscaler",
        "/opt/adl-suite/agent",
        "/opt/adl-suite/core-insights",
        "/opt/adl-suite/dashboard/operations",
        "/bin",
        "/boot",
        "/dev",
        "/etc",
        "/lib",
        "/lib64",
        "/proc",
        "/root",
        "/run",
        "/sys",
        "/usr",
        "/var",
    }
}

// DefaultAllowedPaths limita operaciones al workspace de UltraDev.
func DefaultAllowedPaths() []string {
    root := os.Getenv("ULTRADEV_WORKSPACE_ROOT")
    if root == "" {
        root = "/opt/adl-suite/ultra-dev-workspace"
    }
    return []string{filepath.Clean(root)}
}
