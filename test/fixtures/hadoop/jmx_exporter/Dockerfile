# No public Hadoop image ships the jmx_exporter Java agent.
FROM apache/hadoop:3.5.0
ADD --chmod=755 https://github.com/prometheus/jmx_exporter/releases/download/1.7.0/jmx_prometheus_javaagent-1.7.0.jar /opt/jmx/agent.jar
