package router

type StaticFallback struct {
    Model string
}

func (f StaticFallback) FallbackModel() string {
    if f.Model == "" {
        return "default-llm"
    }
    return f.Model
}
