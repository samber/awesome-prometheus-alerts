# The Monitoring client only speaks TLS: one self-signed certificate, shared by the fake API and the exporter.
FROM --platform=$BUILDPLATFORM python:latest AS certs
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=fake-google \
      -addext "subjectAltName=DNS:monitoring.fake.test" -keyout /key.pem -out /cert.pem

FROM python:latest AS fake-api
COPY --from=certs /cert.pem /key.pem /
COPY fake_api.py /fake_api.py
CMD ["python", "/fake_api.py"]

FROM quay.io/prometheuscommunity/stackdriver-exporter:latest AS exporter
COPY --from=certs /cert.pem /cert.pem
ENV SSL_CERT_FILE=/cert.pem
