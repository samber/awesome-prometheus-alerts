# the project publishes no image: build the last release
FROM golang:1.27 AS build
RUN CGO_ENABLED=0 go install github.com/mdlayher/apcupsd_exporter/cmd/apcupsd_exporter@v0.3.0

FROM debian:13
COPY --from=build /go/bin/apcupsd_exporter /usr/local/bin/apcupsd_exporter
ENTRYPOINT ["apcupsd_exporter"]
