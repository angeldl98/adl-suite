package diff

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"adl-executor-v2/pkg/models"
)

// ApplyDevTrace expone ejecución controlada en workspace DEV.
type ApplyDevTrace struct {
	AppliedOps  []string `json:"applied_ops"`
	SkippedOps  []string `json:"skipped_ops"`
	BackupPaths []string `json:"backup_paths"`
	Warnings    []string `json:"warnings"`
	Errors      []string `json:"errors"`
}

// ApplyDev valida, respalda y escribe solo dentro de workspaceRoot.
func (a *Applier) ApplyDev(ctx context.Context, ops []models.FileOperation, workspaceRoot string) (ApplyDevTrace, error) {
	trace := ApplyDevTrace{
		AppliedOps:  []string{},
		SkippedOps:  []string{},
		BackupPaths: []string{},
		Warnings:    []string{},
		Errors:      []string{},
	}
	root := filepath.Clean(workspaceRoot)
	if root == "" || root == "." || root == string(filepath.Separator) {
		return trace, errors.New("invalid workspace root")
	}
	ts := time.Now().UTC().Format("20060102T150405Z")
	backupBase := filepath.Join(root, ".backup", ts)

	for _, op := range ops {
		select {
		case <-ctx.Done():
			trace.Warnings = append(trace.Warnings, "context cancelled")
			return trace, ctx.Err()
		default:
		}
		target := filepath.Clean(op.Path)
		if !pathWithin(root, target) {
			trace.Errors = append(trace.Errors, fmt.Sprintf("path outside workspace: %s", target))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		if a.validator != nil && !a.validator.IsAllowed(target) {
			trace.Errors = append(trace.Errors, fmt.Sprintf("path blocked by validator: %s", target))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		rel, err := filepath.Rel(root, target)
		if err != nil || strings.HasPrefix(rel, "..") {
			trace.Errors = append(trace.Errors, fmt.Sprintf("failed to compute relative path: %s", target))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}

		backupPath := filepath.Join(backupBase, rel)
		if err := os.MkdirAll(filepath.Dir(backupPath), 0o755); err != nil {
			trace.Errors = append(trace.Errors, fmt.Sprintf("backup mkdir error for %s: %v", target, err))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		orig, err := os.ReadFile(target)
		if err != nil {
			if !errors.Is(err, os.ErrNotExist) {
				trace.Errors = append(trace.Errors, fmt.Sprintf("backup read error for %s: %v", target, err))
				trace.SkippedOps = append(trace.SkippedOps, target)
				continue
			}
			orig = []byte{}
			trace.Warnings = append(trace.Warnings, fmt.Sprintf("no previous file, creating new: %s", target))
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			trace.Errors = append(trace.Errors, fmt.Sprintf("mkdir error for %s: %v", target, err))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		if err := os.WriteFile(backupPath, orig, 0o644); err != nil {
			trace.Errors = append(trace.Errors, fmt.Sprintf("backup write error for %s: %v", target, err))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		trace.BackupPaths = append(trace.BackupPaths, backupPath)

		if err := a.editor.Write(ctx, target, []byte(op.Content)); err != nil {
			trace.Errors = append(trace.Errors, fmt.Sprintf("write error for %s: %v", target, err))
			trace.SkippedOps = append(trace.SkippedOps, target)
			continue
		}
		trace.AppliedOps = append(trace.AppliedOps, target)
	}
	return trace, nil
}

func pathWithin(base, target string) bool {
	base = filepath.Clean(base)
	target = filepath.Clean(target)
	if base == target {
		return true
	}
	return strings.HasPrefix(target, base+string(filepath.Separator))
}

