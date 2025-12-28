package unit

import (
    "testing"

    "adl-executor-v2/internal/core/filesystem"
)

func TestValidatorAllowsConfiguredPath(t *testing.T) {
    v := filesystem.NewValidator([]string{"/allowed"}, []string{"/blocked"})
    if !v.IsAllowed("/allowed") {
        t.Fatalf("expected path to be allowed")
    }
}
