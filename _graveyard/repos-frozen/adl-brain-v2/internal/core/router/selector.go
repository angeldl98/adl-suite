package router

type Selector interface {
    Select(input string) string
}

type StaticSelector struct {
    Model string
}

func (s StaticSelector) Select(_ string) string {
    return s.Model
}
