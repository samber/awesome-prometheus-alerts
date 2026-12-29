data_dir  = "/tmp/nomad"
bind_addr = "0.0.0.0"

client {
  enabled = true
  servers = ["server:4647"]
  # CPU fingerprinting finds no frequency in a Docker Desktop VM on arm64.
  cpu_total_compute = 4000
}

plugin "raw_exec" {
  config {
    enabled = true
  }
}

telemetry {
  prometheus_metrics         = true
  publish_allocation_metrics = true
  publish_node_metrics       = true
}
