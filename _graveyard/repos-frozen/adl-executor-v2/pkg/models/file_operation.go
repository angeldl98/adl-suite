package models

type FileOperation struct {
    Path    string `json:"path"`
    Content string `json:"content"`
}
