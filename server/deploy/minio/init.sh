#!/bin/sh
# Prepares the local MinIO of docker-compose.yml like production
# (deploy/scaleway): a versioned bucket, and a write-only user for the share
# server, allowed s3:PutObject and nothing else.
set -eu

: "${MINIO_URL:=http://minio:9000}"
: "${MINIO_ROOT_USER:=minioadmin}"
: "${MINIO_ROOT_PASSWORD:=minioadmin}"
: "${BUCKET:=awesome-prometheus-alerts-shares}"
: "${SERVER_ACCESS_KEY:=share-server}"
: "${SERVER_SECRET_KEY:=share-server-dev-secret}"
: "${POLICY_FILE:=/init/share-server-policy.json}"

until mc alias set local "$MINIO_URL" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; do
  echo "waiting for MinIO at $MINIO_URL"
  sleep 1
done

mc mb --ignore-existing "local/$BUCKET"
mc version enable "local/$BUCKET"
mc admin policy create local share-server-write "$POLICY_FILE"
mc admin user add local "$SERVER_ACCESS_KEY" "$SERVER_SECRET_KEY"
# Attaching an already attached policy fails; tolerate it so restarts work.
mc admin policy attach local share-server-write --user "$SERVER_ACCESS_KEY" || true
echo "bucket $BUCKET ready, write-only user $SERVER_ACCESS_KEY configured"
