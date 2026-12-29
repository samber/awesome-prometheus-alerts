# Cloudflare publishes no image: build the exporter from a pinned commit, with its vendored dependencies.
FROM golang:1.27 AS build
ADD https://github.com/cloudflare/kafka_zookeeper_exporter.git#b64c8651cea3f8d7f707d00cbc98c0bf0b9db1d7 /go/src/github.com/cloudflare/kafka-zookeeper-exporter
WORKDIR /go/src/github.com/cloudflare/kafka-zookeeper-exporter
RUN GO111MODULE=off CGO_ENABLED=0 go build -o /kafka-zookeeper-exporter .

FROM debian:trixie
COPY --from=build /kafka-zookeeper-exporter /usr/local/bin/
ENTRYPOINT ["kafka-zookeeper-exporter"]
