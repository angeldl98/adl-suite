package reasoning

type Validator struct{}

func NewValidator() Validator {
    return Validator{}
}

func (Validator) Validate(chain Chain) bool {
    return len(chain.steps) > 0
}
