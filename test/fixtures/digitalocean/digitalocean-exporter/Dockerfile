# The exporter cannot override its API URLs: the fake takes over both host names, with a self-signed certificate.
FROM --platform=$BUILDPLATFORM python:3.13 AS certs
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=fake-digitalocean \
      -addext "subjectAltName=DNS:api.digitalocean.com,DNS:s2k7tnzlhrpw.statuspage.io" -keyout /key.pem -out /cert.pem

FROM python:3.13 AS fake-api
COPY --from=certs /cert.pem /key.pem /
COPY fake_api.py /fake_api.py
CMD ["python", "/fake_api.py"]

# The database collector is not in any release: build the master commit that has it.
FROM golang:1.27 AS build
RUN CGO_ENABLED=0 GOBIN=/out go install \
      github.com/metalmatze/digitalocean_exporter@6bb00cbf1f8fc56ab7b0dd996ef00308d2fd6303 \
  && go clean -cache -modcache

FROM debian:bookworm AS master
COPY --from=build /out/digitalocean_exporter /usr/bin/digitalocean_exporter
COPY --from=certs /cert.pem /cert.pem
ENV SSL_CERT_FILE=/cert.pem
ENTRYPOINT ["/usr/bin/digitalocean_exporter"]

FROM metalmatze/digitalocean_exporter:0.6.1 AS release
COPY --from=certs /cert.pem /cert.pem
ENV SSL_CERT_FILE=/cert.pem
