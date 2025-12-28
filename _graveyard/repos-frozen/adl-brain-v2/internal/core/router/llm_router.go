package router

type Router struct {
    selector Selector
    fallback Fallback
}

type Fallback interface {
    FallbackModel() string
}

func NewRouter(selector Selector, fallback Fallback) *Router {
    return &Router{selector: selector, fallback: fallback}
}

func (r *Router) Route(input string) string {
    if r.selector == nil {
        return r.fallbackModel()
    }
    model := r.selector.Select(input)
    if model == "" {
        return r.fallbackModel()
    }
    return model
}

func (r *Router) fallbackModel() string {
    if r.fallback == nil {
        return "default-llm"
    }
    return r.fallback.FallbackModel()
}
