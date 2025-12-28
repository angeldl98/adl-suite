FROM golang:1.21-alpine AS build
WORKDIR /app
COPY . .
RUN go build -o /bin/brain ./cmd/brain

FROM alpine:3.18
WORKDIR /app
COPY --from=build /bin/brain /app/brain
EXPOSE 8081
ENTRYPOINT ["/app/brain"]
