package filesystem

import (
	"context"
	"os"
	"path/filepath"
)

type Editor struct{}

func NewEditor() *Editor { return &Editor{} }

func (e *Editor) Write(ctx context.Context, path string, content []byte) error {
	_ = ctx
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, content, 0o644)
}
