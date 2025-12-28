package plugins

type Registry struct {
    plugins map[string]Plugin
}

func NewRegistry() *Registry {
    return &Registry{plugins: map[string]Plugin{}}
}

func (r *Registry) Register(p Plugin) {
    if p == nil {
        return
    }
    if r.plugins == nil {
        r.plugins = map[string]Plugin{}
    }
    r.plugins[p.Name()] = p
}

func (r *Registry) Get(name string) (Plugin, bool) {
    p, ok := r.plugins[name]
    return p, ok
}
