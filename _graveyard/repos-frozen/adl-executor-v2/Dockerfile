FROM golang:1.21-alpine AS build
WORKDIR /app
COPY . .
RUN go build -o /bin/executor ./cmd/executor

FROM alpine:3.18
WORKDIR /app
COPY --from=build /bin/executor /app/executor
EXPOSE 8082
ENTRYPOINT ["/app/executor"]
