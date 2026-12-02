locals {
  project_id = var.project_id != null ? var.project_id : scaleway_account_project.shares[0].id

  admin_principals = concat(
    [for id in var.admin_user_ids : "user_id:${id}"],
    [for id in var.admin_application_ids : "application_id:${id}"],
  )
}

resource "scaleway_account_project" "shares" {
  count       = var.project_id == null ? 1 : 0
  name        = var.project_name
  description = "Rule files shared with npx awesome-prometheus-alerts share."
}

# ---------------------------------------------------------------------------
# Bucket
# ---------------------------------------------------------------------------

resource "scaleway_object_bucket" "shares" {
  name       = var.bucket_name
  project_id = local.project_id

  # The server can overwrite an object it already wrote; versioning keeps
  # the previous copy recoverable.
  versioning {
    enabled = true
  }

  lifecycle_rule {
    id                                     = "abort-incomplete-multipart-uploads"
    enabled                                = true
    abort_incomplete_multipart_upload_days = var.abort_incomplete_multipart_upload_days
  }

  lifecycle_rule {
    id      = "expire-noncurrent-versions"
    enabled = true

    noncurrent_version_expiration {
      noncurrent_days = var.noncurrent_version_retention_days
    }
  }

  tags = {
    app = "awesome-prometheus-alerts-share-server"
  }
}

resource "scaleway_object_bucket_acl" "shares" {
  bucket     = scaleway_object_bucket.shares.id
  project_id = local.project_id
  acl        = "private"
}

# ---------------------------------------------------------------------------
# Server identity: write-only
# ---------------------------------------------------------------------------

resource "scaleway_iam_application" "server" {
  name        = "awesome-prometheus-alerts-share-server"
  description = "Uploads shared rule files. Can create objects, nothing else."
}

# IAM grants the action project-wide; the bucket policy below narrows it to
# s3:PutObject over TLS on this bucket. Both layers must allow a request.
resource "scaleway_iam_policy" "server" {
  name           = "awesome-prometheus-alerts-share-server-write"
  application_id = scaleway_iam_application.server.id

  rule {
    project_ids          = [local.project_id]
    permission_set_names = ["ObjectStorageObjectsWrite"]
  }
}

resource "scaleway_iam_api_key" "server" {
  application_id = scaleway_iam_application.server.id
  description    = "share-server S3 credentials (write-only)"
  # The S3 API is scoped by project: the key must default to the bucket's project.
  default_project_id = local.project_id
}

# ---------------------------------------------------------------------------
# Reader identity: read-only, for the asynchronous review
# ---------------------------------------------------------------------------

resource "scaleway_iam_application" "reader" {
  count       = var.create_reader ? 1 : 0
  name        = "awesome-prometheus-alerts-share-reader"
  description = "Reads shared rule files for review. Cannot write or delete."
}

resource "scaleway_iam_policy" "reader" {
  count          = var.create_reader ? 1 : 0
  name           = "awesome-prometheus-alerts-share-reader-read"
  application_id = scaleway_iam_application.reader[0].id

  rule {
    project_ids          = [local.project_id]
    permission_set_names = ["ObjectStorageObjectsRead", "ObjectStorageBucketsRead"]
  }
}

resource "scaleway_iam_api_key" "reader" {
  count              = var.create_reader ? 1 : 0
  application_id     = scaleway_iam_application.reader[0].id
  description        = "share-reader S3 credentials (read-only)"
  default_project_id = local.project_id
}

# ---------------------------------------------------------------------------
# Bucket policy
# ---------------------------------------------------------------------------

# Once attached, Object Storage denies every action this policy does not
# explicitly allow, to every principal, including the bucket owner.
resource "scaleway_object_bucket_policy" "shares" {
  bucket     = scaleway_object_bucket.shares.id
  project_id = local.project_id

  policy = jsonencode({
    Version = "2023-04-17"
    Id      = "awesome-prometheus-alerts-shares"
    Statement = concat(
      [
        {
          Sid       = "AdminsFullAccess"
          Effect    = "Allow"
          Principal = { SCW = local.admin_principals }
          Action    = ["s3:*"]
          Resource = [
            scaleway_object_bucket.shares.name,
            "${scaleway_object_bucket.shares.name}/*",
          ]
        },
        {
          Sid       = "ServerWriteOnlyOverTLS"
          Effect    = "Allow"
          Principal = { SCW = "application_id:${scaleway_iam_application.server.id}" }
          Action    = ["s3:PutObject"]
          Resource  = ["${scaleway_object_bucket.shares.name}/*"]
          Condition = { Bool = { "aws:SecureTransport" = "true" } }
        },
      ],
      var.create_reader ? [
        {
          Sid       = "ReaderReadOnlyOverTLS"
          Effect    = "Allow"
          Principal = { SCW = "application_id:${scaleway_iam_application.reader[0].id}" }
          Action    = ["s3:ListBucket", "s3:GetObject", "s3:GetObjectVersion"]
          Resource = [
            scaleway_object_bucket.shares.name,
            "${scaleway_object_bucket.shares.name}/*",
          ]
          Condition = { Bool = { "aws:SecureTransport" = "true" } }
        },
      ] : [],
    )
  })
}
