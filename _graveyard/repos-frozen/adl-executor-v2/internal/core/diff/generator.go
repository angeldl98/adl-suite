package diff

import (
	"context"
	"fmt"
	"os"
	"strings"

	"adl-executor-v2/internal/core/filesystem"
	"adl-executor-v2/pkg/models"
)

type Generator struct {
	validator *filesystem.Validator
}

func NewGenerator(v *filesystem.Validator) *Generator {
	if v == nil {
		v = filesystem.NewValidator(filesystem.DefaultAllowedPaths(), filesystem.DefaultBlockedPaths())
	}
	return &Generator{validator: v}
}

// Propose genera los parches sin aplicarlos.
func (g *Generator) Propose(ctx context.Context, ops []models.FileOperation) ([]models.FileDiff, error) {
	diffs := make([]models.FileDiff, 0, len(ops))
	for _, op := range ops {
		if err := g.guard(op.Path); err != nil {
			return nil, err
		}
		diff, err := g.single(ctx, op)
		if err != nil {
			return nil, err
		}
		diffs = append(diffs, diff)
	}
	return diffs, nil
}

func (g *Generator) single(_ context.Context, op models.FileOperation) (models.FileDiff, error) {
	original := ""
	if b, err := os.ReadFile(op.Path); err == nil {
		original = string(b)
	}
	patch := buildPatch(original, op.Content)
	operation := "update"
	if original == "" {
		operation = "create"
	}
	return models.FileDiff{
		Path:      op.Path,
		Operation: operation,
		Patch:     patch,
	}, nil
}

func (g *Generator) guard(path string) error {
	if g.validator == nil {
		return fmt.Errorf("validator not configured")
	}
	if !g.validator.IsAllowed(path) {
		return fmt.Errorf("path not allowed: %s", path)
	}
	return nil
}

func buildPatch(original, proposed string) string {
	// Formato liviano tipo unified sin dependencia externa.
	var sb strings.Builder
	sb.WriteString("--- original\n")
	sb.WriteString("+++ proposed\n")
	sb.WriteString("@@ diff @@\n")
	sb.WriteString("- ")
	sb.WriteString(strings.ReplaceAll(original, "\n", "\n- "))
	sb.WriteString("\n+ ")
	sb.WriteString(strings.ReplaceAll(proposed, "\n", "\n+ "))
	sb.WriteString("\n")
	return sb.String()
}

