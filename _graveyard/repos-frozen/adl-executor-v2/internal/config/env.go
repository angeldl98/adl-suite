package config

import (
    "os"
    "time"
)

func Load() Config {
    return Config{
        Addr:         getenv("ADL_EXECUTOR_ADDR", ":8082"),
        ReadTimeout:  getDuration("ADL_EXECUTOR_READ_TIMEOUT", 15*time.Second),
        WriteTimeout: getDuration("ADL_EXECUTOR_WRITE_TIMEOUT", 15*time.Second),
        LogLevel:     getenv("ADL_EXECUTOR_LOG_LEVEL", "info"),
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
