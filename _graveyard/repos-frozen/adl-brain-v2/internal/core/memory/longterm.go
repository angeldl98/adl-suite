package memory

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// LongTermMemory almacena reflexiones y trazas previas con índice por ID.
type LongTermMemory struct {
	mu       sync.Mutex
	store    []Entry
	path     string
	embedder Embedder
	loaded   bool
}

type Entry struct {
	ID         string                 `json:"id"`
	CreatedAt  string                 `json:"created_at"`
	Tags       []string               `json:"tags,omitempty"`
	Summary    string                 `json:"summary"`
	Trace      map[string]interface{} `json:"trace,omitempty"`
	Reflection string                 `json:"reflection,omitempty"`
	Timeline   []map[string]interface{} `json:"timeline,omitempty"`
	Policy     map[string]interface{} `json:"policy,omitempty"`
	Safety     []string               `json:"safety,omitempty"`
	Executor   interface{}            `json:"executor,omitempty"`
	Memory     map[string]interface{} `json:"memory,omitempty"`
	Input      string                 `json:"input,omitempty"`
	Vector     []float64              `json:"vector,omitempty"`
}

type TraceRecord struct {
	ID        string
	Input     string
	Tags      []string
	Summary   string
	Trace     map[string]interface{}
	Reflection string
	Timeline  []map[string]interface{}
	Policy    map[string]interface{}
	Safety    []string
	Executor  interface{}
	Memory    map[string]interface{}
}

func NewLongTerm(path string) *LongTermMemory {
	return &LongTermMemory{
		path:     path,
		embedder: DeterministicEmbedder{},
	}
}

// AddTrace guarda una traza completa y devuelve su ID.
func (m *LongTermMemory) AddTrace(ctx context.Context, record TraceRecord) (string, error) {
	_ = ctx
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.loadLocked(); err != nil {
		return "", err
	}
	if record.ID == "" {
		record.ID = generateID()
	}
	entry := Entry{
		ID:         record.ID,
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
		Tags:       record.Tags,
		Summary:    record.Summary,
		Trace:      record.Trace,
		Reflection: record.Reflection,
		Timeline:   record.Timeline,
		Policy:     record.Policy,
		Safety:     record.Safety,
		Executor:   record.Executor,
		Memory:     record.Memory,
		Input:      record.Input,
	}
	if m.embedder != nil {
		entry.Vector = m.embedder.Embed(entry.Summary)
	}
	m.store = append(m.store, entry)
	if err := m.persistLocked(); err != nil {
		return "", err
	}
	return entry.ID, nil
}

// Get devuelve una traza por ID.
func (m *LongTermMemory) Get(id string) (Entry, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.loadLocked(); err != nil {
		return Entry{}, false, err
	}
	for _, e := range m.store {
		if e.ID == id {
			return e, true, nil
		}
	}
	return Entry{}, false, nil
}

// Latest devuelve las últimas N trazas.
func (m *LongTermMemory) Latest(n int) ([]Entry, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.loadLocked(); err != nil {
		return nil, err
	}
	if n <= 0 || n >= len(m.store) {
		out := make([]Entry, len(m.store))
		copy(out, m.store)
		return out, nil
	}
	out := make([]Entry, n)
	for i := 0; i < n; i++ {
		out[i] = m.store[len(m.store)-1-i]
	}
	return out, nil
}

// Summaries devuelve solo resúmenes recientes.
func (m *LongTermMemory) Summaries(limit int) ([]string, error) {
	entries, err := m.Latest(limit)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(entries))
	for _, e := range entries {
		out = append(out, e.Summary)
	}
	return out, nil
}

// Search devuelve entradas ordenadas por similitud.
func (m *LongTermMemory) Search(_ context.Context, query string, limit int) []Entry {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.loadLocked(); err != nil {
		return nil
	}
	if m.embedder == nil || len(m.store) == 0 {
		return nil
	}
	qv := m.embedder.Embed(query)
	results := make([]Entry, len(m.store))
	copy(results, m.store)
	sortBySimilarity(results, qv)
	if limit > 0 && len(results) > limit {
		return results[:limit]
	}
	return results
}

// Stats devuelve conteo simple.
func (m *LongTermMemory) Stats() map[string]interface{} {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.loadLocked(); err != nil {
		return map[string]interface{}{"entries": len(m.store), "error": err.Error()}
	}
	return map[string]interface{}{
		"entries": len(m.store),
	}
}

func (m *LongTermMemory) persistLocked() error {
	if m.path == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(m.path), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(m.store, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(m.path, data, 0o644)
}

func (m *LongTermMemory) loadLocked() error {
	if m.loaded {
		return nil
	}
	m.loaded = true
	if m.path == "" {
		return nil
	}
	if _, err := os.Stat(m.path); err != nil {
		return nil
	}
	content, err := os.ReadFile(m.path)
	if err != nil {
		return err
	}
	if len(content) == 0 {
		return nil
	}
	return json.Unmarshal(content, &m.store)
}

func sortBySimilarity(entries []Entry, query []float64) {
	type pair struct {
		entry Entry
		score float64
	}
	pairs := make([]pair, 0, len(entries))
	for _, e := range entries {
		pairs = append(pairs, pair{entry: e, score: cosineSimilarity(query, e.Vector)})
	}
	for i := 0; i < len(pairs); i++ {
		for j := i + 1; j < len(pairs); j++ {
			if pairs[j].score > pairs[i].score {
				pairs[i], pairs[j] = pairs[j], pairs[i]
			}
		}
	}
	for i := range entries {
		entries[i] = pairs[i].entry
	}
}

func generateID() string {
	return time.Now().UTC().Format("20060102T150405.000Z0700")
}

