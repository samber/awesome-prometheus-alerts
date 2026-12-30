# Spinnaker services expose no Prometheus endpoint on their own: add the Armory observability plugin.
ARG SERVICE

# The asset name carries the version: resolve the latest release tag first.
FROM curlimages/curl:latest AS download
RUN url=$(curl -fsS -o /dev/null -w '%{redirect_url}' https://github.com/armory-plugins/armory-observability-plugin/releases/latest/download/tag) \
  && tag=$(basename "$(dirname "$url")") \
  && curl -fsSL -o /tmp/plugin.zip "https://github.com/armory-plugins/armory-observability-plugin/releases/download/$tag/armory-observability-plugin-${tag}.zip"

FROM busybox:latest AS plugin
COPY --from=download /tmp/plugin.zip /plugin.zip
RUN unzip /plugin.zip -d /plugins

# Exact pin: `2026.4-latest` reports a non-SemVer version, which the plugin framework refuses.
FROM ghcr.io/spinnaker/${SERVICE}:2026.4.3-ubuntu
ARG SERVICE
COPY --from=plugin --chown=spinnaker --chmod=755 /plugins/${SERVICE}.zip /opt/spinnaker/plugins/
