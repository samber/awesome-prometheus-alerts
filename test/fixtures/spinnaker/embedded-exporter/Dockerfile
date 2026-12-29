# Spinnaker services expose no Prometheus endpoint on their own: add the Armory observability plugin.
ARG SERVICE

FROM busybox:1.37.0 AS plugin
ADD https://github.com/armory-plugins/armory-observability-plugin/releases/download/v3.0.0/armory-observability-plugin-v3.0.0.zip /plugin.zip
RUN unzip /plugin.zip -d /plugins

FROM ghcr.io/spinnaker/${SERVICE}:2026.4.3-ubuntu
ARG SERVICE
COPY --from=plugin --chown=spinnaker --chmod=755 /plugins/${SERVICE}.zip /opt/spinnaker/plugins/
