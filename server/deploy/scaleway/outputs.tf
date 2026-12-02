output "bucket" {
  description = "Bucket name (S3_BUCKET)."
  value       = scaleway_object_bucket.shares.name
}

output "region" {
  description = "Bucket region (S3_REGION)."
  value       = var.region
}

output "endpoint" {
  description = "S3 endpoint (S3_ENDPOINT)."
  value       = "https://s3.${var.region}.scw.cloud"
}

output "project_id" {
  description = "Project holding the bucket."
  value       = local.project_id
}

output "server_env" {
  description = "Environment variables for the share server. Read with: terraform output -raw server_env"
  sensitive   = true
  value       = <<-EOT
    S3_BUCKET=${scaleway_object_bucket.shares.name}
    S3_REGION=${var.region}
    S3_ENDPOINT=https://s3.${var.region}.scw.cloud
    S3_FORCE_PATH_STYLE=false
    AWS_ACCESS_KEY_ID=${scaleway_iam_api_key.server.access_key}
    AWS_SECRET_ACCESS_KEY=${scaleway_iam_api_key.server.secret_key}
  EOT
}

output "reader_access_key" {
  description = "Access key of the read-only reviewer application."
  value       = var.create_reader ? scaleway_iam_api_key.reader[0].access_key : null
}

output "reader_secret_key" {
  description = "Secret key of the read-only reviewer application."
  sensitive   = true
  value       = var.create_reader ? scaleway_iam_api_key.reader[0].secret_key : null
}
