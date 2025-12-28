package diff

import (
	"context"
	"fmt"

	"adl-executor-v2/internal/core/filesystem"
	"adl-executor-v2/pkg/models"
)

type Applier struct {
	editor    *filesystem.Editor
	validator *filesystem.Validator
}

func NewApplier(editor *filesystem.Editor, validator *filesystem.Validator) *Applier {
	if editor == nil {
		editor = filesystem.NewEditor()
	}
	if validator == nil {
		validator = filesystem.NewValidator(filesystem.DefaultAllowedPaths(), filesystem.DefaultBlockedPaths())
	}
	return &Applier{editor: editor, validator: validator}
}

func (a *Applier) Apply(ctx context.Context, ops []models.FileOperation) error {
	for _, op := range ops {
		if !a.validator.IsAllowed(op.Path) {
			return fmt.Errorf("path not allowed: %s", op.Path)
		}
		if err := a.editor.Write(ctx, op.Path, []byte(op.Content)); err != nil {
			return err
		}
	}
	return nil
}
