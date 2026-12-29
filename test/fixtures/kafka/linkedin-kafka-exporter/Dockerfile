# Neither Burrow nor burrow_exporter publishes a public image.
FROM golang:1.27 AS build
RUN CGO_ENABLED=0 go install github.com/linkedin/Burrow@v1.9.6

FROM debian:trixie AS burrow
COPY --from=build /go/bin/Burrow /usr/local/bin/burrow
CMD ["burrow", "--config-dir", "/etc/burrow"]

FROM debian:trixie AS burrow-exporter
RUN apt-get update && apt-get install -y --no-install-recommends unzip
ADD https://github.com/jirwin/burrow_exporter/releases/download/v0.0.6/burrow-exporter_linux_amd64.zip /tmp/exporter.zip
RUN unzip -j /tmp/exporter.zip -d /usr/local/bin && chmod +x /usr/local/bin/burrow-exporter
ENTRYPOINT ["burrow-exporter"]
