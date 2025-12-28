package logging

import (
    "encoding/json"
    "time"
)

type logEntry struct {
    Timestamp time.Time              `json:"ts"`
    Level     string                 `json:"level"`
    Message   string                 `json:"msg"`
    Fields    map[string]interface{} `json:"fields,omitempty"`
}

func format(level, msg string, fields map[string]interface{}) []byte {
    entry := logEntry{
        Timestamp: time.Now().UTC(),
        Level:     level,
        Message:   msg,
        Fields:    fields,
    }
    b, _ := json.Marshal(entry)
    return b
}
