package taskgraph

type State string

const (
    StatePending   State = "pending"
    StateRunning   State = "running"
    StateCompleted State = "completed"
    StateFailed    State = "failed"
)
