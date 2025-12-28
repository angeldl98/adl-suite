package reasoning

type ContextManager struct {
    context string
}

func NewContextManager() *ContextManager {
    return &ContextManager{}
}

func (c *ContextManager) SetContext(ctx string) {
    c.context = ctx
}

func (c *ContextManager) GetContext() string {
    return c.context
}
