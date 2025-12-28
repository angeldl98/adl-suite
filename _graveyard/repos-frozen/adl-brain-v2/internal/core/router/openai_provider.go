package router

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"adl-brain-v2/internal/config"
)

// OpenAIProvider implementa LLMRouter sobre la API HTTP de OpenAI.
type OpenAIProvider struct {
	apiKey     string
	model      string
	baseURL    string
	httpClient *http.Client
}

type openAIChatRequest struct {
	Model    string                   `json:"model"`
	Messages []map[string]string      `json:"messages"`
	Stream   bool                     `json:"stream"`
	Options  map[string]interface{}   `json:"-"`
}

type openAIChatResponse struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
}

func NewOpenAIProvider(cfg config.OpenAI) *OpenAIProvider {
	client := &http.Client{Timeout: 30 * time.Second}
	baseURL := cfg.BaseURL
	if baseURL == "" {
		baseURL = "https://api.openai.com/v1"
	}
	return &OpenAIProvider{
		apiKey:     cfg.APIKey,
		model:      cfg.Model,
		baseURL:    baseURL,
		httpClient: client,
	}
}

// Complete envía un prompt y devuelve el contenido de la primera elección.
func (p *OpenAIProvider) Complete(ctx context.Context, prompt string, options map[string]interface{}) (string, error) {
	if useMock(options) || p.apiKey == "" {
		return fmt.Sprintf("[mock-openai:%s] %s", p.model, prompt), nil
	}

	reqBody := openAIChatRequest{
		Model: p.model,
		Messages: []map[string]string{
			{"role": "user", "content": prompt},
		},
		Stream: false,
		Options: options,
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/chat/completions", p.baseURL), bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := p.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("openai http status %d", resp.StatusCode)
	}

	var decoded openAIChatResponse
	if err := json.NewDecoder(resp.Body).Decode(&decoded); err != nil {
		return "", err
	}
	if len(decoded.Choices) == 0 || decoded.Choices[0].Message.Content == "" {
		return "", errors.New("openai: empty response")
	}
	return decoded.Choices[0].Message.Content, nil
}

func useMock(options map[string]interface{}) bool {
	if options == nil {
		return false
	}
	if mock, ok := options["mock"].(bool); ok && mock {
		return true
	}
	return false
}

