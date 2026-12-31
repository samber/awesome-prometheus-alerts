# MinIO no longer serves community images or binaries: build it from source.
FROM golang:latest AS build
# The caches are dropped in the same layer to save disk.
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath -ldflags="-s -w" \
      github.com/minio/minio@latest \
  && go clean -cache -modcache

FROM debian:latest
COPY --from=build /out/minio /usr/bin/minio
ENTRYPOINT ["/usr/bin/minio"]
