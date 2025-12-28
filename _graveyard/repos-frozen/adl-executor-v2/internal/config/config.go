package config

import "time"

type Config struct {
    Addr          string
    ReadTimeout   time.Duration
    WriteTimeout  time.Duration
    LogLevel      string
    WorkspaceRoot string
}

func (c Config) Address() string {
    if c.Addr == "" {
        return ":8082"
    }
    return c.Addr
}
