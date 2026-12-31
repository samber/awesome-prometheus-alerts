# The asset name carries the version: resolve the latest release tag first.
FROM curlimages/curl:latest AS download
RUN url=$(curl -fsS -o /dev/null -w '%{redirect_url}' https://github.com/prometheus/jmx_exporter/releases/latest/download/tag) \
  && tag=$(basename "$(dirname "$url")") \
  && curl -fsSL -o /tmp/agent.jar "https://github.com/prometheus/jmx_exporter/releases/download/$tag/jmx_prometheus_javaagent-${tag#v}.jar"

# No public Hadoop image ships the jmx_exporter Java agent.
# The floating `3` tag lags behind the newest release: pin it.
FROM apache/hadoop:3.5.0
COPY --from=download --chmod=755 /tmp/agent.jar /opt/jmx/agent.jar
