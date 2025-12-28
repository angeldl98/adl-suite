package config

import "time"

type Config struct {
    Addr         string
    ReadTimeout  time.Duration
    WriteTimeout time.Duration
    LogLevel     string
    OpenAI       OpenAI
	Executor     Executor
	Observability Observability
    WorkspaceRoot string
}

type OpenAI struct {
    APIKey string
    Model  string
    BaseURL string
}

type Executor struct {
	URL     string
	Timeout time.Duration
}

type Observability struct {
	URL     string
	Token   string
	Timeout time.Duration
}

func (c Config) Address() string {
    if c.Addr == "" {
        return ":8081"
    }
    return c.Addr
}
