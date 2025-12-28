package config

import (
    "os"
    "time"
)

func Load() Config {
	return Config{
		Addr:         getenv("ADL_BRAIN_ADDR", ":8081"),
		ReadTimeout:  getDuration("ADL_BRAIN_READ_TIMEOUT", 15*time.Second),
		WriteTimeout: getDuration("ADL_BRAIN_WRITE_TIMEOUT", 15*time.Second),
		LogLevel:     getenv("ADL_BRAIN_LOG_LEVEL", "info"),
		OpenAI: OpenAI{
			APIKey:  getenv("OPENAI_API_KEY", ""),
			Model:   getenv("OPENAI_MODEL", "gpt-4o-mini"),
			BaseURL: getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
		},
		Executor: Executor{
			URL:     getenv("ADL_EXECUTOR_V2_URL", "http://localhost:8082"),
			Timeout: getDuration("ADL_EXECUTOR_V2_TIMEOUT", 20*time.Second),
		},
		Observability: Observability{
			URL:     getenv("ADL_OBSERVABILITY_URL", "http://localhost:9000/log"),
			Token:   getenv("ADL_OBSERVABILITY_TOKEN", ""),
			Timeout: getDuration("ADL_OBSERVABILITY_TIMEOUT", 5*time.Second),
		},
		WorkspaceRoot: getenv("ULTRADEV_WORKSPACE_ROOT", "/opt/adl-suite/ultra-dev-workspace"),
	}
}

func getenv(key, def string) string {
    if v := os.Getenv(key); v != "" {
        return v
    }
    return def
}

func getDuration(key string, def time.Duration) time.Duration {
    if v := os.Getenv(key); v != "" {
        if parsed, err := time.ParseDuration(v); err == nil {
            return parsed
        }
    }
    return def
}
