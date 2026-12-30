# systemd_exporter needs a running systemd: no public image ships both.
FROM debian:latest
RUN apt-get update && apt-get install -y --no-install-recommends systemd dbus
COPY --from=quay.io/prometheuscommunity/systemd-exporter:latest /bin/systemd_exporter /usr/local/bin/systemd_exporter
COPY units/ /etc/systemd/system/
RUN systemctl enable systemd-exporter.service demo.socket demo.timer
CMD ["/lib/systemd/systemd"]
