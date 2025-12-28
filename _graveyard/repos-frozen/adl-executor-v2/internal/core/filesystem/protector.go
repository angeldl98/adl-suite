package filesystem

import (
    "errors"
    "path/filepath"
)

type Protector struct {
    validator *Validator
}

func NewProtector(v *Validator) *Protector {
    return &Protector{validator: v}
}

func (p *Protector) Guard(path string) error {
    clean := filepath.Clean(path)
    if p.validator == nil {
        return errors.New("validator not configured")
    }
    if !p.validator.IsAllowed(clean) {
        return errors.New("path not allowed")
    }
    return nil
}
