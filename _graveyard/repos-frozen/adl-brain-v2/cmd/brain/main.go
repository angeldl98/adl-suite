package main

import (
    "context"
    "log"

    "adl-brain-v2/internal/api"
    "adl-brain-v2/internal/config"
    "adl-brain-v2/internal/logging"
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
