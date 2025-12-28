package logging

import (
    "fmt"
    "io"
    "log"
    "os"
    "path/filepath"
    "time"
)

const serviceName = "executor-v2"
const logDir = "/opt/adl-suite/logs/service-logs"

type Logger struct {
    level string
    out   *log.Logger
}

func New() *Logger {
    writer := buildWriter()
    return &Logger{
        level: LevelInfo,
        out:   log.New(writer, "", 0),
    }
}

func (l *Logger) SetLevel(level string) {
    l.level = level
}

func (l *Logger) log(level, msg string, fields map[string]interface{}) {
    if fields == nil {
        fields = map[string]interface{}{}
    }
    l.out.Println(string(format(level, msg, fields)))
}

func (l *Logger) Debug(msg string, fields map[string]interface{}) { l.log(LevelDebug, msg, fields) }
func (l *Logger) Info(msg string, fields map[string]interface{})  { l.log(LevelInfo, msg, fields) }
func (l *Logger) Warn(msg string, fields map[string]interface{})  { l.log(LevelWarn, msg, fields) }
func (l *Logger) Error(msg string, err error, fields map[string]interface{}) {
    if fields == nil {
        fields = map[string]interface{}{}
    }
    if err != nil {
        fields["error"] = err.Error()
    }
    l.log(LevelError, msg, fields)
}

func buildWriter() io.Writer {
    fileWriter, err := openLogFile(serviceName)
    if err != nil {
        return os.Stdout
    }
    return io.MultiWriter(os.Stdout, fileWriter)
}

func openLogFile(service string) (io.Writer, error) {
    if err := os.MkdirAll(logDir, 0o755); err != nil {
        return nil, err
    }
    name := filepath.Join(logDir, fmt.Sprintf("%s-%s.log", service, time.Now().UTC().Format("2006-01-02")))
    f, err := os.OpenFile(name, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
    if err != nil {
        return nil, err
    }
    return f, nil
}
