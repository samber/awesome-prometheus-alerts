# Scaleway bucket for the share server

Terraform configuration for the bucket that stores shared rule files, and for the credentials of the server that writes to it.

## What it creates

| Resource | Purpose |
| --- | --- |
| Project `awesome-prometheus-alerts-shares` | Holds only this bucket (skipped when `project_id` is set). IAM permission sets apply to every bucket of a project, so a dedicated project keeps the server's write permission confined to this bucket. |
| Bucket (private, versioned) | Uploads. Lifecycle rules abort incomplete multipart uploads after 1 day and delete overwritten versions after 90 days. |
| Application `share-server` + API key | **Write-only**: IAM `ObjectStorageObjectsWrite`, narrowed by the bucket policy to `s3:PutObject` over TLS. It cannot list, read or delete. |
| Application `share-reader` + API key | Read-only (`s3:ListBucket`, `s3:GetObject`), for your asynchronous review. Disable with `create_reader = false`. |
| Bucket policy | Full access for the admins you list, `s3:PutObject` for the server, read for the reader. |

Since the server can overwrite an object it already wrote, versioning keeps the previous copy until the lifecycle rule expires it. In practice, every upload lands in a new timestamped folder.

## ⚠️ Bucket policy lock-out

As soon as a bucket has a policy, Scaleway denies every action that the policy does not explicitly allow, to every principal, the bucket owner included. List yourself in `admin_user_ids`, and the application running Terraform in `admin_application_ids` if Terraform does not use your own API key. Terraform refuses to apply with both lists empty.

## Usage

```sh
cd server/deploy/scaleway
cp terraform.tfvars.example terraform.tfvars   # set admin_user_ids
export SCW_ACCESS_KEY=… SCW_SECRET_KEY=… SCW_DEFAULT_ORGANIZATION_ID=…
terraform init
terraform apply

# Environment variables for the share server (S3_* and write-only AWS_* keys)
terraform output -raw server_env

# Read-only credentials for reviewing uploads
terraform output reader_access_key
terraform output -raw reader_secret_key
```

The API keys' secrets are stored in the Terraform state. Keep the state in an encrypted remote backend, or at least out of git: `.gitignore` already excludes local state and `terraform.tfvars`.

## Reviewing uploads

With the reader key, any S3 client works:

```sh
aws s3 sync s3://awesome-prometheus-alerts-shares ./shares \
  --endpoint-url https://s3.fr-par.scw.cloud --exclude "_healthcheck/*"
```

Process only folders that contain a `manifest.json` (see `../../README.md`).
