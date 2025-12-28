package main

import (
    "context"
    "log"

    "adl-executor-v2/internal/api"
    "adl-executor-v2/internal/config"
    "adl-executor-v2/internal/logging"
)

func main() {
    ctx := context.Background()
    cfg := config.Load()
    logger := logging.New()

    server := api.NewServer(cfg, logger)
    if err := server.Start(ctx); err != nil {
        log.Fatalf("server error: %v", err)
    }
}
