# Burrow publishes no public image.
FROM golang:1.27 AS build
RUN CGO_ENABLED=0 go install github.com/linkedin/Burrow@v1.9.6

FROM debian:trixie AS burrow
COPY --from=build /go/bin/Burrow /usr/local/bin/burrow
CMD ["burrow", "--config-dir", "/etc/burrow"]
