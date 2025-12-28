package models

type Task struct {
    ID     string   `json:"id"`
    Action string   `json:"action"`
    Needs  []string `json:"needs,omitempty"`
}
