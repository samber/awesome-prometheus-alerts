# No public image ships the plugin. Its version must match the OpenSearch version.
FROM opensearchproject/opensearch:latest
RUN v=$(basename /usr/share/opensearch/lib/opensearch-[0-9]*.jar .jar) && v=${v#opensearch-}.0 \
  && /usr/share/opensearch/bin/opensearch-plugin install --batch "https://github.com/opensearch-project/opensearch-prometheus-exporter/releases/download/$v/prometheus-exporter-$v.zip"
