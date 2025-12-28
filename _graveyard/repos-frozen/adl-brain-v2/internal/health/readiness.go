package health

func Readiness() Status {
    return Status{Name: "readiness", Status: "ok"}
}
