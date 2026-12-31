# The upstream image is distroless: the fake zpool and zfs scripts need a shell.
FROM debian:latest
COPY --from=ghcr.io/pdf/zfs_exporter:latest /bin/zfs_exporter /bin/zfs_exporter
COPY --chmod=755 fake/zpool fake/zfs /usr/local/bin/
ENTRYPOINT ["/bin/zfs_exporter"]
