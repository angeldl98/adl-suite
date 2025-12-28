package reasoning

type Chain struct {
    steps []string
}

func NewChain(steps ...string) Chain {
    return Chain{steps: steps}
}

func (c Chain) Steps() []string {
    return c.steps
}
