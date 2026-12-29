# No public image exists. The v1.0.0 release (2016) has no mongodb_up metric: build master at its last commit (2018).
FROM golang:1.27 AS build
ADD https://github.com/dcu/mongodb_exporter.git#8f53431089a13bc46f4f86533451c01b60582478 /src
WORKDIR /src
# The repository predates Go modules: pin the revisions of its glide.lock.
RUN go mod init github.com/dcu/mongodb_exporter \
    && go mod edit -replace github.com/rwynn/gtm=github.com/jacksontj/gtm@v0.0.0-20180315235731-495abc277593 \
    && go get \
        github.com/golang/glog@23def4e6c14b4da8ac2ed8007337bc5eb5007998 \
        github.com/prometheus/client_golang@v0.8.0 \
        github.com/prometheus/client_model@6f3806018612930941127f2a7c6c453ba2c527d2 \
        github.com/prometheus/common@e3fb1a1acd7605367a2b378bc2e2f893c05174b7 \
        github.com/prometheus/procfs@a6e9df898b1336106c743392c48ee0b71f5c4efa \
        gopkg.in/mgo.v2@3f83fa5005286a7fe593b055f0d7771a7dce4655 \
    && go mod tidy \
    && CGO_ENABLED=0 go build -o /mongodb_exporter .

FROM debian:13
COPY --from=build /mongodb_exporter /usr/local/bin/mongodb_exporter
ENTRYPOINT ["mongodb_exporter"]
