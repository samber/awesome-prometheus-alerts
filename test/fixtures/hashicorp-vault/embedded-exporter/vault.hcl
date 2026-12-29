storage "raft" {
  path    = "/vault/file"
  node_id = "vault-1"
}

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = true
  telemetry {
    unauthenticated_metrics_access = true
  }
}

api_addr      = "http://vault:8200"
cluster_addr  = "http://vault:8201"
disable_mlock = true

telemetry {
  prometheus_retention_time = "1h"
  disable_hostname          = true
  # Token counts are recomputed every 10m by default.
  usage_gauge_period = "10s"
}
