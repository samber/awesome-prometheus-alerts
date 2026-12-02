variable "region" {
  description = "Scaleway region of the bucket."
  type        = string
  default     = "fr-par"
}

variable "bucket_name" {
  description = "Globally unique bucket name. Must match S3_BUCKET in the server configuration."
  type        = string
  default     = "awesome-prometheus-alerts-shares"
}

variable "project_id" {
  description = "Existing Scaleway project to use. When null, a dedicated project is created: IAM permission sets apply to every bucket of a project, so a dedicated project keeps the server's write permission confined to this bucket."
  type        = string
  default     = null
}

variable "project_name" {
  description = "Name of the dedicated project, when project_id is null."
  type        = string
  default     = "awesome-prometheus-alerts-shares"
}

variable "admin_user_ids" {
  description = "IAM user IDs keeping full access to the bucket. Once a bucket policy exists, any principal not listed in it loses access, including the bucket owner."
  type        = list(string)
  default     = []
}

variable "admin_application_ids" {
  description = "IAM application IDs keeping full access to the bucket. Include the application whose API key runs Terraform, if any, or later applies will fail."
  type        = list(string)
  default     = []

  validation {
    condition     = length(var.admin_application_ids) + length(var.admin_user_ids) > 0
    error_message = "Set at least one of admin_user_ids or admin_application_ids, otherwise the bucket policy locks every human and Terraform out of the bucket."
  }
}

variable "create_reader" {
  description = "Create a read-only application (list + get) for the asynchronous review of uploads."
  type        = bool
  default     = true
}

variable "noncurrent_version_retention_days" {
  description = "Days to keep a previous object version after an overwrite. The server credentials can overwrite but not delete, so versioning is the recovery path."
  type        = number
  default     = 90
}

variable "abort_incomplete_multipart_upload_days" {
  description = "Days after which incomplete multipart uploads are aborted (they are billed until then)."
  type        = number
  default     = 1
}
