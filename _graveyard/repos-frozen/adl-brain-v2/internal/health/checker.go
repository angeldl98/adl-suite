package health

type Status struct {
    Name   string `json:"name"`
    Status string `json:"status"`
}

func Aggregate(statuses ...Status) []Status {
    return statuses
}
