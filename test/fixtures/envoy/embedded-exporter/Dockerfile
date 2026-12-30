# Generates a throwaway certificate at build time, so that no private key is committed.
FROM nginx:latest AS cert
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=fixture.test \
    -addext subjectAltName=DNS:fixture.test -keyout /tmp/tls.key -out /tmp/tls.crt

FROM envoyproxy/envoy:v1.40-latest
# 0755, not 0644: the mode also applies to the created directory, and envoy does not run as root.
COPY --from=cert --chmod=0755 /tmp/tls.crt /tmp/tls.key /certs/
