# Burrow publishes no public image.
FROM golang:latest AS build
RUN CGO_ENABLED=0 go install github.com/linkedin/Burrow@latest

FROM debian:latest AS burrow
COPY --from=build /go/bin/Burrow /usr/local/bin/burrow
CMD ["burrow", "--config-dir", "/etc/burrow"]
