package config

import "fmt"

func Validate(cfg Config) error {
    if cfg.ReadTimeout <= 0 {
        return fmt.Errorf("read timeout must be positive")
    }
    if cfg.WriteTimeout <= 0 {
        return fmt.Errorf("write timeout must be positive")
    }
    if cfg.WorkspaceRoot == "" {
        return fmt.Errorf("workspace root is required")
    }
    return nil
}
