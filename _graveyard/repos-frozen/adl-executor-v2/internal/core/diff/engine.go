package diff

import (
	"context"
	"fmt"

	"adl-executor-v2/internal/core/filesystem"
	"adl-executor-v2/pkg/models"
)

type Engine struct {
	generator *Generator
	applier   *Applier
	validator *filesystem.Validator
}

func NewEngine(validator *filesystem.Validator) *Engine {
	if validator == nil {
		validator = filesystem.NewValidator(filesystem.DefaultAllowedPaths(), filesystem.DefaultBlockedPaths())
	}
	return &Engine{
		generator: NewGenerator(validator),
		applier:   NewApplier(nil, validator),
		validator: validator,
	}
}

// Plan simplemente devuelve las propuestas de cambio.
func (e *Engine) Plan(ctx context.Context, ops []models.FileOperation) ([]models.FileDiff, error) {
	return e.generator.Propose(ctx, ops)
}

// Propose calcula el diff estructurado sin escribir en disco.
func (e *Engine) Propose(ctx context.Context, ops []models.FileOperation) ([]models.FileDiff, error) {
	return e.generator.Propose(ctx, ops)
}

// Apply aplica los cambios después de validar paths.
func (e *Engine) Apply(ctx context.Context, ops []models.FileOperation) ([]models.FileDiff, error) {
	diffs, err := e.generator.Propose(ctx, ops)
	if err != nil {
		return nil, err
	}
	if err := e.applier.Apply(ctx, ops); err != nil {
		return nil, err
	}
	return diffs, nil
}

// ApplyDev aplica cambios solo dentro de workspaceRoot con backups y traza.
func (e *Engine) ApplyDev(ctx context.Context, ops []models.FileOperation, workspaceRoot string) ([]models.FileDiff, ApplyDevTrace, error) {
	trace := ApplyDevTrace{}
	if workspaceRoot == "" {
		trace.Errors = append(trace.Errors, "workspace root missing")
		return nil, trace, fmt.Errorf("workspace root missing")
	}
	diffs, err := e.generator.Propose(ctx, ops)
	if err != nil {
		return nil, trace, err
	}
	t, err := e.applier.ApplyDev(ctx, ops, workspaceRoot)
	if err != nil {
		trace.Errors = append(trace.Errors, err.Error())
	}
	return diffs, t, err
}

