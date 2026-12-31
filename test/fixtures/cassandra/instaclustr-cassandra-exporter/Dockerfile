# The asset name carries the version: resolve the latest release tag first.
FROM curlimages/curl:latest AS download
RUN url=$(curl -fsS -o /dev/null -w '%{redirect_url}' https://github.com/instaclustr/cassandra-exporter/releases/latest/download/tag) \
  && tag=$(basename "$(dirname "$url")") \
  && curl -fsSL -o /tmp/agent.jar "https://github.com/instaclustr/cassandra-exporter/releases/download/$tag/cassandra-exporter-agent-${tag#v}.jar"

# No public image ships the agent. It supports Cassandra 4.1.4+ on the 4.1 line.
FROM cassandra:4.1
COPY --from=download --chmod=644 /tmp/agent.jar /opt/cassandra/lib/cassandra-exporter-agent.jar
