package memory

import "context"

type Manager struct {
    storage Storage
}

func NewManager(storage Storage) *Manager {
    return &Manager{storage: storage}
}

func (m *Manager) Store(ctx context.Context, key string, value string) error {
    return m.storage.Store(ctx, key, value)
}

func (m *Manager) Retrieve(ctx context.Context, key string) (string, error) {
    return m.storage.Retrieve(ctx, key)
}
