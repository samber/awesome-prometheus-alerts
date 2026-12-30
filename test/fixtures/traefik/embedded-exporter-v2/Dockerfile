# Generates a throwaway certificate at build time, so that no private key is committed.
FROM nginx:latest AS cert
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=fixture.test \
    -addext subjectAltName=DNS:fixture.test -keyout /tmp/tls.key -out /tmp/tls.crt

FROM traefik:latest
COPY --from=cert /tmp/tls.crt /tmp/tls.key /certs/
