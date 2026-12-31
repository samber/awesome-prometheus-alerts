# Throwaway certificate for api.cloudflare.com, generated at build time and trusted by the exporter only.
FROM python:latest AS certs
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=api.cloudflare.com \
  -addext subjectAltName=DNS:api.cloudflare.com -keyout /key.pem -out /cert.pem

FROM certs AS fake
COPY fake.py /fake.py
CMD ["python3", "-u", "/fake.py"]

FROM ghcr.io/lablabs/cloudflare-exporter:latest AS exporter
COPY --from=certs /cert.pem /fake-ca.pem
ENV SSL_CERT_FILE=/fake-ca.pem
