package workflow

type State string

const (
    StatePlan    State = "plan"
    StatePropose State = "propose"
    StateApply   State = "apply"
)
