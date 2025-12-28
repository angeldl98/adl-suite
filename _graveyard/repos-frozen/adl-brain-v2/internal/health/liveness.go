package health

func Liveness() Status {
    return Status{Name: "liveness", Status: "ok"}
}
