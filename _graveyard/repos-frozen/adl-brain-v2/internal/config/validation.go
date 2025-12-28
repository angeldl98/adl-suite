package config

import "fmt"

func Validate(cfg Config) error {
    if cfg.ReadTimeout <= 0 {
        return fmt.Errorf("read timeout must be positive")
    }
    if cfg.WriteTimeout <= 0 {
        return fmt.Errorf("write timeout must be positive")
    }
    if cfg.OpenAI.Model == "" {
        return fmt.Errorf("openai model must be set")
    }
	if cfg.Executor.URL == "" {
		return fmt.Errorf("executor url must be set")
	}
	if cfg.Observability.URL == "" {
		return fmt.Errorf("observability url must be set")
	}
    return nil
}
