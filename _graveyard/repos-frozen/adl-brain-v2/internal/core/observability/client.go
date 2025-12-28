package observability

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"time"

	"adl-brain-v2/internal/config"
)

type Client struct {
	url     string
	token   string
	client  *http.Client
}

type Event struct {
	Type     string `json:"type"`
	ID       string `json:"id,omitempty"`
	Severity string `json:"severity,omitempty"`
	Summary  string `json:"summary,omitempty"`
	TraceID  string `json:"trace_id,omitempty"`
}

func New(cfg config.Observability) *Client {
	timeout := cfg.Timeout
	if timeout == 0 {
		timeout = 5 * time.Second
	}
	return &Client{
		url:   cfg.URL,
		token: cfg.Token,
		client: &http.Client{Timeout: timeout},
	}
}

func (c *Client) Send(ctx context.Context, ev Event) error {
	if c == nil || c.url == "" {
		return nil
	}
	body, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.url, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil // no hard fail; observability is best-effort
	}
	return nil
}

