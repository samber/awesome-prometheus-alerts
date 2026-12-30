# the project publishes no image: build the last release
FROM golang:latest AS build
RUN CGO_ENABLED=0 go install github.com/mdlayher/apcupsd_exporter/cmd/apcupsd_exporter@latest

FROM debian:latest
COPY --from=build /go/bin/apcupsd_exporter /usr/local/bin/apcupsd_exporter
ENTRYPOINT ["apcupsd_exporter"]
