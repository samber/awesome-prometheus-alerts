# MinIO no longer serves community images or binaries: build the last release from source.
FROM golang:1.27 AS build
# Commit of tag RELEASE.2025-10-15T17-29-55Z. The caches are dropped in the same layer to save disk.
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath -ldflags="-s -w" \
      github.com/minio/minio@9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a \
  && go clean -cache -modcache

FROM debian:bookworm
COPY --from=build /out/minio /usr/bin/minio
ENTRYPOINT ["/usr/bin/minio"]
