# The asset name carries the version: resolve the latest release tag first.
FROM curlimages/curl:latest AS download
RUN url=$(curl -fsS -o /dev/null -w '%{redirect_url}' https://github.com/aerogear/keycloak-metrics-spi/releases/latest/download/tag) \
  && tag=$(basename "$(dirname "$url")") \
  && curl -fsSL -o /tmp/spi.jar "https://github.com/aerogear/keycloak-metrics-spi/releases/download/$tag/keycloak-metrics-spi-${tag#v}.jar"

FROM quay.io/keycloak/keycloak:latest
COPY --from=download --chmod=644 /tmp/spi.jar /opt/keycloak/providers/keycloak-metrics-spi.jar
