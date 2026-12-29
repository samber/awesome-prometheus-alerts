require "prometheus_exporter"
require "prometheus_exporter/client"
require "prometheus_exporter/instrumentation"

PrometheusExporter::Client.default = PrometheusExporter::Client.new(host: "exporter")
PrometheusExporter::Instrumentation::Process.start(type: "app", frequency: 5)

loop do
  Array.new(10_000) { "x" * 100 } # allocations for the GC
  sleep 1
end
