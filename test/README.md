# Rule regression tests

From the repository root, with Ruby, `liquid-cli`, mikefarah/yq, jq and promtool installed:

```sh
bash test/generate.sh
promtool check rules test/rules/*/*.yml
promtool test rules test/*.test.yml
```

The generator uses the Publish workflow's Liquid template. Generated files are ignored;
change `_data/rules.yml`, not `dist/rules/`.

The fixtures evaluate complete exporter rule files, including labels, annotations and
pending periods. Their synthetic samples follow these producer contracts, listed
in the order of their exporters in `_data/rules.yml`:

- [Prometheus v3.17.0 main.go, line 1011](https://github.com/prometheus/prometheus/blob/v3.17.0/cmd/prometheus/main.go#L1011),
  [metric.go, line 92](https://github.com/prometheus/prometheus/blob/v3.17.0/notifier/metric.go#L92)
  and [agent db.go, line 152](https://github.com/prometheus/prometheus/blob/v3.17.0/tsdb/agent/db.go#L152):
  an agent creates the notifier too, so it exports `prometheus_notifications_alertmanagers_discovered`, always 0 because
  its configuration refuses an `alerting` section. A Prometheus server does not export `prometheus_agent_active_series`.
- [Alertmanager v0.35.1 cluster/delegate.go, lines 78–83](https://github.com/prometheus/alertmanager/blob/v0.35.1/cluster/delegate.go#L78-L83):
  `alertmanager_cluster_members` counts the instance and its peers, and exists only with clustering enabled.
  `alertmanager_build_info` carries the release in `version`.
- [node_exporter v1.13.1 uname.go, lines 24–75](https://github.com/prometheus/node_exporter/blob/v1.13.1/collector/uname.go#L24-L75):
  `node_uname_info` is always 1 and carries the kernel in its `release` and `version` labels,
  so a kernel upgrade ends one series and starts another. A reboot on the same kernel stays quiet.
- [node_exporter v1.13.1 hwmon_linux.go, lines 265–292](https://github.com/prometheus/node_exporter/blob/v1.13.1/collector/hwmon_linux.go#L265-L292):
  `temp*_alarm` becomes `node_hwmon_temp_alarm`, exported raw as 0 or 1. `temp*_crit_alarm` becomes
  `node_hwmon_temp_crit_alarm_celsius`, multiplied by 0.001 like a temperature, so a raised alarm reads 0.001.
- [dcgm-exporter 4.9.0 default-counters.csv, line 47](https://github.com/NVIDIA/dcgm-exporter/blob/4.9.0/etc/default-counters.csv#L47)
  and [server.go, lines 616-642](https://github.com/NVIDIA/dcgm-exporter/blob/4.9.0/internal/pkg/server/server.go#L616-L642):
  the default list collects `DCGM_FI_DEV_GPU_UTIL_RATIO`, one gauge per GPU, so a healthy exporter
  always serves it. `/health` writes OK without checking DCGM collection, so `up` stays 1 while the
  GPU series are gone. `up` and `absent(up{job=...})` are evaluated per scrape target.
- [cAdvisor v0.62.0 prometheus.go, lines 2205–2230](https://github.com/google/cadvisor/blob/v0.62.0/lib/metrics/prometheus.go#L2205-L2230)
  and [Kubernetes v1.38.0 server.go, lines 1482–1518](https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/server/server.go#L1482-L1518):
  a standalone cAdvisor labels a container with `id`, `name` and `image`. The kubelet adds `pod`, `namespace` and `container`,
  so `container!=""` selects Kubernetes containers and `pod=""` everything else.
- [windows_exporter v0.32.3 mscluster_node.go, lines 87–92](https://github.com/prometheus-community/windows_exporter/blob/v0.32.3/internal/collector/mscluster/mscluster_node.go#L87-L92):
  `windows_mscluster_node_build_number` has one series per node of the failover cluster, named in `node`, with the OS build as its value.
  Every member serves the whole list.
- [vmware_exporter 0.18.4](https://pypi.org/project/vmware-exporter/0.18.4/) `vmware_exporter.py`, `host_labels` and `_vmware_get_hosts`:
  `vmware_host_product_info` has `host_name`, `dc_name`, `cluster_name`, `version` and `build`. `cluster_name` is empty outside a vSphere cluster,
  and `version` is `unknown` when vCenter returns none.
- [prometheus-pve-exporter 3.12.0](https://pypi.org/project/prometheus-pve-exporter/3.12.0/) `collector/cluster.py`:
  `pve_version_info` is the version of the scraped node. `pve_cluster_info` exists only in a cluster, with `id="cluster/<name>"`.
  Both need `cluster=1`.
- [Netdata v2.13.1 plugin_diskspace.c, lines 301–325](https://github.com/netdata/netdata/blob/v2.13.1/src/collectors/diskspace.plugin/plugin_diskspace.c#L301-L325):
  each dimension of a chart (`avail`, `used`, `reserved for root`) is its own series with a `dimension` label,
  and the unit of the chart is part of the metric name. Disk space has been in `GiB` since Netdata 1.12,
  and the scrape option `oldunits=yes` [brings the `GB` name back](https://github.com/netdata/netdata/blob/v2.13.1/src/exporting/prometheus/prometheus.c#L243-L255).
- [Netdata v2.13.1 system-ram.h, lines 53–56](https://github.com/netdata/netdata/blob/v2.13.1/src/collectors/common-contexts/system-ram.h#L53-L56),
  [freebsd_sysctl.c, lines 979–987](https://github.com/netdata/netdata/blob/v2.13.1/src/collectors/freebsd.plugin/freebsd_sysctl.c#L979-L987)
  and [macos_mach_smi.c, lines 124–133](https://github.com/netdata/netdata/blob/v2.13.1/src/collectors/macos.plugin/macos_mach_smi.c#L124-L133):
  Linux splits memory into `free`, `used`, `cached` and `buffers`. FreeBSD has `inactive` and `cache`, macOS `inactive`, and neither has `cached`.
- [Netdata v2.13.1 smartctl/charts.go, lines 147–159](https://github.com/netdata/netdata/blob/v2.13.1/src/go/plugin/go.d/collector/smartctl/charts.go#L147-L159):
  the smartctl collector names a chart after the SMART attribute that smartctl reports, so `Reallocated_Sector_Ct` becomes
  `netdata_smartctl_device_smart_attr_reallocated_sector_ct_sectors_average`. Checked with a simulated drive on 1.46.1 and 2.13.1.
- [Netdata images](https://hub.docker.com/r/netdata/netdata/tags) 1.44.3, 1.45.0 and 2.13.1, with their default configuration:
  `netdata_system_cpu_percentage_average` has one series per `dimension` for the whole host on each of them. Only 1.44.3 also serves the per-core `netdata_cpu_cpu_*`.
- [process-exporter v0.8.7 process_collector.go, lines 278–281](https://github.com/ncabatoff/process-exporter/blob/v0.8.7/collector/process_collector.go#L278-L281):
  the CPU time of a group is split into `mode="user"` and `mode="system"`.
- [mysqld_exporter v0.21.0 slave_status.go, line 35](https://github.com/prometheus/mysqld_exporter/blob/v0.21.0/collector/slave_status.go#L35)
  and [lines 139-155](https://github.com/prometheus/mysqld_exporter/blob/v0.21.0/collector/slave_status.go#L139-L155):
  each numeric column of the replica status becomes `mysql_slave_status_<column>`. MySQL 8.4 removed
  `SHOW SLAVE STATUS`, so the exporter falls back to `SHOW REPLICA STATUS`, whose columns are named
  `Replica_*` and `Source_*`. `Seconds_Behind_Source` is NULL, so not exported, while a thread is stopped.
- [mysqld_exporter v0.21.0 global_variables.go, lines 185–200](https://github.com/prometheus/mysqld_exporter/blob/v0.21.0/collector/global_variables.go#L185-L200)
  and [perf_schema_replication_group_members.go, lines 49–95](https://github.com/prometheus/mysqld_exporter/blob/v0.21.0/collector/perf_schema_replication_group_members.go#L49-L95):
  `mysql_version_info` has the server string in `version`, suffix included. `mysql_global_variables_server_id` is numeric,
  and `mysql_galera_variables_info` has `wsrep_cluster_name`. The group members table gives one series per member, with `member_version`.
- [postgres_exporter v0.21.1 collector/pg_replication_slots.go, line 35](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_replication_slots.go#L35)
  and [collector/pg_locks.go, line 46](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_locks.go#L46):
  `pg_replication_slots_active` has `slot_name` and `database`, `pg_locks_count` has `datname` and `mode`.
  `pg_replication_is_replica` and `pg_settings_*` have only the target labels. Before v0.20.0, `pg_settings_*` also had `server`.
- [postgres_exporter v0.21.1 collector/pg_stat_user_tables.go, lines 92–110](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_stat_user_tables.go#L92-L110):
  the table statistics have `datname`, `schemaname` and `relname`. A table that was never auto vacuumed reports 0 as its last time.
- [postgres_exporter v0.21.1 collector/pg_setting.go, lines 87–89](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_setting.go#L87-L89):
  `pg_settings_pending_restart` has one series per setting that waits for a restart, with the setting in `name`. Every other `pg_settings_*` is a single series.
- [postgres_exporter v0.21.1 postgres_exporter.go, lines 601–608](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/exporter/postgres_exporter.go#L601-L608)
  and [collector/pg_stat_replication.go, lines 36–59](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_stat_replication.go#L36-L59):
  `pg_static` has `server`, `version` and `short_version`. `pg_stat_replication_*` has one series per WAL sender, named in
  `application_name`, so a server has one for a standby, a logical subscriber or a backup tool. `pg_receivewal` and `pg_basebackup`
  [use their program name](https://doxygen.postgresql.org/streamutil_8c_source.html), and Barman uses
  [`barman_receive_wal` and `barman_streaming_backup`](https://docs.pgbarman.org/release/3.0.1/barman.5.html).
- [iamseth/oracledb_exporter](https://github.com/iamseth/oracledb_exporter) 0.6.0, `default-metrics.toml`:
  `oracledb_wait_time_*` is the time waited divided by the length of the interval, so 1 means that one session waits all the time.
- [Patroni 5.0.0](https://pypi.org/project/patroni/5.0.0/) `patroni/api.py`, `do_GET_metrics` (line 595):
  every series carries `scope` (the cluster) and `name` (the member), and each member reports only itself.
  Patroni 3.x serves both `patroni_primary` and `patroni_master`. While PostgreSQL is stopped,
  `patroni_xlog_replayed_location` reads 0 and `patroni_replica` can stay 1.
- [prometheus-pgbouncer-exporter 2.1.2 collector.py](https://github.com/spreaker/prometheus-pgbouncer-exporter/blob/2.1.2/prometheus_pgbouncer_exporter/collector.py):
  `pgbouncer_pools_*` has one series per `database` and `user`, `pgbouncer_config_max_client_conn`
  one per PgBouncer without those labels.
- [CloudNativePG 1.30.1 pg_collector.go, lines 108–215](https://github.com/cloudnative-pg/cloudnative-pg/blob/v1.30.1/pkg/management/postgres/webserver/metricserver/pg_collector.go#L108-L215)
  and [default-monitoring.yaml, lines 110–200](https://github.com/cloudnative-pg/cloudnative-pg/blob/v1.30.1/config/manager/default-monitoring.yaml#L110-L200):
  `cnpg_collector_up` carries `cluster`, the WAL archive gauge has `value="ready"|"done"`,
  `pg_stat_archiver` runs only on the primary and reports -1 for a time that was never set,
  and the replication lag query reports 0 once everything received has been replayed.
- [redis_exporter v1.101.1 exporter/info.go, lines 201–228](https://github.com/oliver006/redis_exporter/blob/v1.101.1/exporter/info.go#L201-L228):
  `redis_instance_info` has `redis_version` and `master_replid`, plus `valkey_version` on Valkey, where `redis_version` stays 7.2.4.
  `redis_cluster_enabled` is 1 on a Redis Cluster node.
- [memcached_exporter v0.18.0 exporter.go, lines 1027–1028](https://github.com/prometheus/memcached_exporter/blob/v0.18.0/pkg/exporter/exporter.go#L1027-L1028):
  hits and misses are two series of `memcached_commands_total`, told apart by `status`.
- [mongodb_exporter v0.56.0 metrics.go, lines 957–980](https://github.com/percona/mongodb_exporter/blob/v0.56.0/exporter/metrics.go#L957-L980)
  and [v1_compatibility.go, lines 974–980](https://github.com/percona/mongodb_exporter/blob/v0.56.0/exporter/v1_compatibility.go#L974-L980):
  the tickets have `txn_rw`, the replica set members have `rs_nm`. The oplog timestamps are in seconds, `optimeDate` is in milliseconds.
- [dcu/mongodb_exporter v1.0.0 replset_status.go, lines 58–62](https://github.com/dcu/mongodb_exporter/blob/v1.0.0/collector/replset_status.go#L58-L62)
  and [metrics.go, lines 400–402](https://github.com/dcu/mongodb_exporter/blob/v1.0.0/collector/metrics.go#L400-L402):
  the last build has no `state` on the optime date. Open cursors are split into `total`, `pinned` and `timed_out`.
- [mongodb_exporter v0.56.0 metrics.go, line 108](https://github.com/percona/mongodb_exporter/blob/v0.56.0/exporter/metrics.go#L108)
  and [dcu/mongodb_exporter v1.0.0 connections.go, lines 8–12](https://github.com/dcu/mongodb_exporter/blob/v1.0.0/collector/connections.go#L8-L12):
  open and free connections are two series of one metric, told apart by `conn_type` or `state`.
- [mongodb_exporter v0.56.0 topology_info.go, line 38](https://github.com/percona/mongodb_exporter/blob/v0.56.0/exporter/topology_info.go#L38):
  `rs_state` repeats the value of `mongodb_rs_myState`, so a failover ends one series and starts another.
- [mongodb_exporter v0.56.0 diagnostic_data_collector.go, lines 152–153](https://github.com/percona/mongodb_exporter/blob/v0.56.0/exporter/diagnostic_data_collector.go#L152-L153):
  `mongodb_version_info` is served in compatible mode only, with the server release in `mongodb`. `mongodb_rs_myState` has `cl_id`
  and exists only on replica set members.
- [elasticsearch_exporter v1.11.0 collector.go, lines 193–212](https://github.com/prometheus-community/elasticsearch_exporter/blob/v1.11.0/collector/collector.go#L193-L212):
  `elasticsearch_scrape_success` is one series per enabled `collector`, 0 on any error, missing data included.
  v1.5.0 to v1.11.0 enable only `cluster-info` by default; later releases add `cluster-health` and `nodes`.
- [opensearch-prometheus-exporter 3.10.1.0 PrometheusMetricsCollector.java, lines 646–661](https://github.com/opensearch-project/opensearch-prometheus-exporter/blob/3.10.1.0/src/main/java/org/opensearch/plugin/prometheus/collector/PrometheusMetricsCollector.java#L646-L661)
  and [OpenSearch 3.10.0 ThreadPool.java, line 107](https://github.com/opensearch-project/OpenSearch/blob/3.10.0/server/src/main/java/org/opensearch/threadpool/ThreadPool.java#L107):
  completed and rejected requests differ in `type`. Bulk requests run in the `write` pool, there is no `bulk` pool.
- [instaclustr/cassandra-exporter](https://github.com/instaclustr/cassandra-exporter) 0.9.14:
  `cassandra_endpoint_active` has the address of the node in `endpoint`. The Prometheus Operator adds its own `endpoint` target label,
  so Prometheus renames the first one to `exported_endpoint`.
- [criteo/cassandra_exporter](https://github.com/criteo/cassandra_exporter) 2.3.8:
  `cassandra_stats` holds every JMX value under its `name` label. The exporter reads each value again after `maxScrapFrequencyInSec`, 50 seconds by default.
- [ClickHouse 26.8 ServerAsynchronousMetrics.cpp, lines 400–404](https://github.com/ClickHouse/ClickHouse/blob/v26.8.2.7-lts/src/Interpreters/ServerAsynchronousMetrics.cpp#L400-L404):
  each disk is one series of `DiskAvailable` and `DiskUsed` with a `disk` label. Before 26.8, the disk name ended the metric name.
- [ClickHouse 26.8 Server.cpp, line 1575](https://github.com/ClickHouse/ClickHouse/blob/v26.8.30.8-lts/programs/server/Server.cpp#L1575):
  `ClickHouseMetrics_VersionInteger` is the release as a number. `ClickHouseMetrics_ZooKeeperSession` counts Keeper sessions, 0 without Keeper.
- [couchdb-prometheus-exporter v30.17.0 exporter.go, lines 233–240](https://github.com/gesellix/couchdb-prometheus-exporter/blob/v30.17.0/lib/exporter.go#L233-L240):
  `status_codes` has `code` and `node_name`, `requests` only `node_name`.
- [rabbitmq_prometheus core metrics collector](https://github.com/rabbitmq/rabbitmq-server/blob/main/deps/rabbitmq_prometheus/src/collectors/prometheus_rabbitmq_core_metrics_collector.erl):
  `rabbitmq_identity_info` is 1 on every node and is the metric carrying `rabbitmq_cluster`, so cluster-wide
  rules join on it.
- [RabbitMQ images](https://hub.docker.com/_/rabbitmq/tags) 3.8.34 and 3.9.0, with their default configuration:
  both serve `rabbitmq_channel_messages_unroutable_*`, a sum over the open channels, which falls when a channel closes.
  Only 3.9.0 serves `rabbitmq_global_messages_unroutable_*`, one counter per `protocol` for the whole life of the node.
- [zookeeper-exporter v0.1.13 main.go, lines 148–150](https://github.com/dabealu/zookeeper-exporter/blob/v0.1.13/main.go#L148-L150):
  `zk_version` has `zk_host` and `version`. `zk_quorum_size` comes from `mntr`, which only ensemble members report.
- [BookKeeper LedgerDirsManager.java](https://github.com/apache/bookkeeper/blob/master/bookkeeper-server/src/main/java/org/apache/bookkeeper/bookie/LedgerDirsManager.java)
  and [BookieStateManager.java](https://github.com/apache/bookkeeper/blob/master/bookkeeper-server/src/main/java/org/apache/bookkeeper/bookie/BookieStateManager.java):
  the disk usage of a ledger directory is a percentage, and `bookie_SERVER_STATUS` is 1 when writable, 0 when read-only.
  Neither carries a pod name: `kubernetes_pod_name` comes from the PodMonitor of the Pulsar Helm chart.
- [prometheus-nats-exporter v0.20.3 collector.go, lines 249–257](https://github.com/nats-io/prometheus-nats-exporter/blob/v0.20.3/collector/collector.go#L249-L257):
  a string of `/varz` becomes a series of value 1 with `server_id` and `value`, such as `gnatsd_varz_version` and `gnatsd_varz_cluster_name`.
  The vector is reset for each server. `gnatsd_varz_routes` is 0 on a standalone server.
- [HAProxy v3.3.0 stats-proxy.c, lines 90–163](https://github.com/haproxy/haproxy/blob/v3.3.0/src/stats-proxy.c#L90-L163):
  `requests_denied_total` counts HTTP requests, `denied_connections_total` counts connections.
- [Envoy v1.40.2 well_known_names.cc, lines 70–71](https://github.com/envoyproxy/envoy/blob/v1.40.2/source/common/config/well_known_names.cc#L70-L71):
  the class in `upstream_rq_<class>xx` becomes the `envoy_response_code_class` label, which
  `upstream_rq_completed` does not have.
- Envoy v1.40.2, checked with 2 certificates: `envoy_server_days_until_first_cert_expiring` is 29 for a certificate that expires in 30 days and 0 for an expired one.
  It is an unsigned number of whole days, so it is never negative.
- [GarbageCollectorMXBean](https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/GarbageCollectorMXBean.html):
  the JMX agent copies the bean name to `gc`. Names read from JDK 11, the last LTS release with the CMS collector.
- [client_golang v1.23.2 collectors/go_collector_latest.go, lines 26–28](https://github.com/prometheus/client_golang/blob/v1.23.2/prometheus/collectors/go_collector_latest.go#L26-L28):
  `MetricsAll` enables `go_cpu_classes_*`, the CPU time that [runtime/metrics](https://pkg.go.dev/runtime/metrics) gives per class. The total is GOMAXPROCS times the wall time.
  `go_gc_duration_seconds_sum` only adds the stop-the-world pauses.
- [Spark 4.2.0 PrometheusResource.scala, lines 48–64](https://github.com/apache/spark/blob/v4.2.0/core/src/main/scala/org/apache/spark/status/api/v1/PrometheusResource.scala#L48-L64):
  both duration metrics are in seconds. The existing lifetime ratio is retained.
- [HBase 2.5.16 MetricsRegionServerSource.java, lines 212–426](https://github.com/apache/hbase/blob/rel/2.5.16/hbase-hadoop-compat/src/main/java/org/apache/hadoop/hbase/regionserver/MetricsRegionServerSource.java#L212-L426),
  [Hadoop 3.5.0 JvmMetricsInfo.java, lines 36–38](https://github.com/apache/hadoop/blob/rel/release-3.5.0/hadoop-common-project/hadoop-common/src/main/java/org/apache/hadoop/metrics2/source/JvmMetricsInfo.java#L36-L38)
  and [MRAppMetrics.java, lines 41–48](https://github.com/apache/hadoop/blob/rel/release-3.5.0/hadoop-mapreduce-project/hadoop-mapreduce-client/hadoop-mapreduce-client-app/src/main/java/org/apache/hadoop/mapreduce/v2/app/metrics/MRAppMetrics.java#L41-L48):
  the JMX exporter lowercases the attribute names. The heap is in MB and the `put` latency in milliseconds. Checked on HBase 2.5.16, but
  the MapReduce names come from the source only.
- [Hadoop 3.5.0 sources](https://repo1.maven.org/maven2/org/apache/hadoop/hadoop-hdfs/3.5.0/hadoop-hdfs-3.5.0-sources.jar),
  `DatanodeManager.java`, lines 1010–1025: `DistinctVersionCount` counts the software versions of the live DataNodes that a NameNode sees.
- [kube-state-metrics v2.21.0 job.go, lines 43, 282, 370–405](https://github.com/kubernetes/kube-state-metrics/blob/v2.21.0/internal/store/job.go#L43):
  every Job series has only the `namespace` and `job_name` labels. `kube_job_status_completion_time`
  exists only once the Job has succeeded, so `absent()` of it cannot tell running Jobs apart;
  a running Job is one with `kube_job_status_active > 0`.
- [Kubernetes 1.37.0 x509.go, lines 50–74](https://github.com/kubernetes/kubernetes/blob/v1.37.0/staging/src/k8s.io/apiserver/pkg/authentication/request/x509/x509.go#L50-L74):
  classic certificate histogram boundaries, with target labels added by scraping.
  The quantile is job-wide; the count-side labels and value are retained by `and on(job)`.
- [Nomad v2.1.1 state_store.go, lines 6066–6160](https://github.com/hashicorp/nomad/blob/v2.1.1/nomad/state/state_store.go#L6066-L6160):
  the job summary only adds to `Failed` (a terminal client status) and only takes from
  `Lost` when a lost allocation comes back. A failure from an hour ago stays quiet.
- [consul_exporter v0.13.0 consul_exporter.go, lines 297–338](https://github.com/prometheus/consul_exporter/blob/v0.13.0/pkg/exporter/consul_exporter.go#L297-L338):
  `consul_serf_lan_member_info` has `member`, `role` (`consul` for a server, `node` for a client) and `version`, and its value is the serf status, 1 when alive.
- [etcd v3.7.5 membership/cluster.go, lines 846–859](https://github.com/etcd-io/etcd/blob/v3.7.5/server/etcdserver/api/membership/cluster.go#L846-L859):
  `etcd_network_known_peers` has one series per member, the local one included, at 1, and a removed member at 0.
- [openstack-exporter v1.7.0 nova.go, lines 28–33](https://github.com/openstack-exporter/openstack-exporter/blob/v1.7.0/exporters/nova.go#L28-L33):
  `openstack_nova_server_status` has one series per server, and its value is the index of the status in this list: 0 for `ACTIVE`, 4 for `ERROR`.
- [Cluster Autoscaler 1.36.2 metrics.go, lines 195–320](https://github.com/kubernetes/autoscaler/blob/cluster-autoscaler-1.36.2/cluster-autoscaler/metrics/metrics.go#L195-L320)
  and [lines 642–685](https://github.com/kubernetes/autoscaler/blob/cluster-autoscaler-1.36.2/cluster-autoscaler/metrics/metrics.go#L642-L685):
  `last_activity` holds the Unix time of each activity, `nodes_count` has one series per
  node `state` and `unschedulable_pods_count` separates `unschedulable` from
  `scheduler_unprocessed` pods. Only the `unschedulable` ones count.
- [Karpenter v1.15.1 cloudprovider/metrics/cloudprovider.go, lines 64–119](https://github.com/kubernetes-sigs/karpenter/blob/v1.15.1/pkg/cloudprovider/metrics/cloudprovider.go#L64-L119)
  and [state/cluster.go, lines 152–181](https://github.com/kubernetes-sigs/karpenter/blob/v1.15.1/pkg/controllers/state/cluster.go#L152-L181):
  cloud provider errors are counted per `controller`, `method`, `provider`, `error` and
  `nodepool`, and `Cluster.Synced()` sets `karpenter_cluster_state_synced` to 1 or 0 with no labels.
  `NodeClaimNotFoundError` and `InsufficientCapacityError` stay quiet.
- [Jenkins Prometheus plugin](https://plugins.jenkins.io/prometheus/):
  `default_jenkins_builds_health_score` goes from 0 to 100, with one series per job in `jenkins_job`.
- [flux2-monitoring-example kube-state-metrics-config.yaml, lines 77–95](https://github.com/fluxcd/flux2-monitoring-example/blob/7ab65dc8b90f7a6751d88f18bbb4e1bee33bf334/monitoring/controllers/kube-prometheus-stack/kube-state-metrics-config.yaml#L77-L95)
  and [source-controller v1.10.3 gitrepository_controller.go, lines 239–241](https://github.com/fluxcd/source-controller/blob/v1.10.3/internal/controller/gitrepository_controller.go#L239-L241):
  `gotk_resource_info` is always 1 and carries the state in its `ready` label, so a state change ends one series
  and starts another. A source that succeeds is checked again only after its `spec.interval`.
- [GitLab 19.4.0 server_metrics.rb, lines 14–41](https://gitlab.com/gitlab-org/gitlab/-/blob/v19.4.0/lib/gitlab/sidekiq_middleware/server_metrics.rb#L14-41):
  the largest finite completion and queue-duration buckets are 300 and 60 seconds.
  The rules use a strict greater-than-5% tail-event policy above those boundaries, not
  an interpolated p95. Exactly 5% and observations exactly at the time boundary stay quiet.
- [Prometheus v3.15.0 promparse.go, line 265](https://github.com/prometheus/prometheus/blob/v3.15.0/model/textparse/promparse.go#L265):
  Prometheus 3 rewrites an integer `le` as a float when it scrapes, so `le="300"` is stored as `le="300.0"`.
- [GitLab images](https://hub.docker.com/r/gitlab/gitlab-ce/tags) 19.7.0, idle: `gitlab_ruby_threads_max_expected_threads` has one series per `pid`.
  A Puma worker runs 21 or 22 threads for 9 expected, Sidekiq 33 for 10. `gitlab_ci_pipeline_failure_reasons` is a counter.
  gitlab-exporter also serves `sidekiq_running_jobs`, with the class of the job in `name`.
- [Spinnaker AmazonClientProvider.java](https://github.com/spinnaker/spinnaker/blob/main/clouddriver/clouddriver-aws/src/main/java/com/netflix/spinnaker/clouddriver/aws/security/AmazonClientProvider.java):
  the AWS rate limiter counts the milliseconds that it waits. Names read from the jars of 2025.1 to 2026.4: 2026.2.7 has the names of
  both AWS SDKs, 2026.3.0 only the `v2` one.
- [CoreDNS 1.15.0 pkg/proxy/metrics.go, lines 11–26](https://github.com/coredns/coredns/blob/v1.15.0/plugin/pkg/proxy/metrics.go#L11-L26):
  the forward plugin reports each upstream with `proxy_name="forward"` and `to`. The request histogram
  also has `rcode`, so its `_count` replaces the old `coredns_forward_responses_total`.
- [Vault v2.2.3 vault/core_metrics.go](https://github.com/hashicorp/vault/blob/v2.2.3/vault/core_metrics.go):
  `vault_core_active` is 1 on the active node and 0 on a standby, with a `cluster` label holding the Vault
  cluster name. Checked with `test/fixtures/hashicorp-vault`: a sealed node stops emitting it.
- [External Secrets Operator v2.15.0 esmetrics.go, lines 127–172](https://github.com/external-secrets/external-secrets/blob/v2.15.0/pkg/controllers/externalsecret/esmetrics/esmetrics.go#L127-L172)
  and [runtime/metrics/metrics.go, lines 34–52](https://github.com/external-secrets/external-secrets/blob/v2.15.0/runtime/metrics/metrics.go#L34-L52):
  the Ready condition keeps one series per status, 1 for the current one and 0 for the
  opposite one. Provider calls are counted per `provider`, `call` and `status` (`success`
  or `error`); a provider with no calls in the window stays quiet.
- [Kyverno v1.20.0 pkg/metrics/controller.go, lines 36–77](https://github.com/kyverno/kyverno/blob/v1.20.0/pkg/metrics/controller.go#L36-L77)
  and [pkg/breaker/breaker.go](https://github.com/kyverno/kyverno/blob/v1.20.0/pkg/breaker/breaker.go):
  Kyverno exports OpenTelemetry counters, so `kyverno_controller_drop` is scraped as
  `kyverno_controller_drop_total{controller_name}` and the breaker counts a drop per
  admission report it skips while more ephemeral reports than `--maxAdmissionReports` exist.
- [keycloak-metrics-spi 7.0.0](https://github.com/aerogear/keycloak-metrics-spi/tree/7.0.0):
  each event type has one counter for successes and one for errors, the second with an `error` label. A series does not exist before its first event.
- [IF-MIB, RFC 2863](https://www.rfc-editor.org/rfc/rfc2863):
  `ifSpeed` is in bit/s and stops at 4294967295. `ifHighSpeed` is in units of 1,000,000 bit/s, rounded to the nearest unit.
- [Cilium v1.20.0 metrics.go, lines 1070–1075](https://github.com/cilium/cilium/blob/v1.20.0/pkg/metrics/metrics.go#L1070-L1075),
  [node_manager.go, lines 534–539](https://github.com/cilium/cilium/blob/v1.20.0/operator/pkg/ipam/nodemanager/node_manager.go#L534-L539)
  and [v1.19.0 node_manager.go, lines 500–517](https://github.com/cilium/cilium/blob/v1.19.0/pkg/ipam/node_manager.go#L500-L517):
  the Kubernetes API calls carry `host`, `method` and `return_code`, with no resource name. `ipam_available_ips` is
  the capacity of a node, used IPs included. `ipam_ips{type="available"}`, removed in v1.20.0, counted the free IPs.
- [prometheus_wireguard_exporter 3.6.6](https://github.com/MindFlavor/prometheus_wireguard_exporter):
  the byte counters include the handshakes and the keepalives. An idle tunnel with a 25-second keepalive on both sides measured 5 B/s, sent and received together.
- [Ceph v20.2.0 MMDSBeacon.h, line 66](https://github.com/ceph/ceph/blob/v20.2.0/src/messages/MMDSBeacon.h#L66):
  the health check of a read-only MDS is `MDS_READ_ONLY` in `ceph_health_detail`.
- [Longhorn v1.11.0 volume_collector.go, lines 306–324](https://github.com/longhorn/longhorn-manager/blob/v1.11.0/metrics_collector/volume_collector.go#L306-L324)
  and [node_collector.go, lines 199–215](https://github.com/longhorn/longhorn-manager/blob/v1.11.0/metrics_collector/node_collector.go#L199-L215):
  robustness is one series per `state` label, 1 for the current state and 0 for the others.
  Each longhorn-manager reports only its own node, so a node that is down has no status
  series and is found by comparing with `longhorn_node_count_total`.
- [MinIO internal/kms/kms.go, lines 264–289](https://github.com/minio/minio/blob/9e49d5e7a648/internal/kms/kms.go#L264-L289):
  `request_failure` counts the 5xx of the KMS, an unreachable KMS included, and `request_error` the 4xx.
  `minio_cluster_kms_online` probes the KMS before RELEASE.2024-05-10T01-41-38Z and is always 1 since.
- [MinIO cmd/metrics-v2.go, lines 2622–2640](https://github.com/minio/minio/blob/7aac2a2c5b7c/cmd/metrics-v2.go#L2622-L2640):
  `minio_software_version_info` is 0 and carries the release in `version`. The cluster endpoint serves one series per `server`.
- [cloudwatch_exporter v0.18.0 CloudWatchCollector.java](https://github.com/prometheus/cloudwatch_exporter/blob/v0.18.0/src/main/java/io/prometheus/cloudwatch/CloudWatchCollector.java):
  `toSnakeCase` splits a CloudWatch name between a lowercase letter or digit and a capital, so `UnHealthyHostCount` becomes `un_healthy_host_count`.
  The exporter sets its own `job` label, which Prometheus stores as `exported_job`.
- [stackdriver_exporter v0.20.0 monitoring_collector.go, lines 257–281](https://github.com/prometheus-community/stackdriver_exporter/blob/v0.20.0/collectors/monitoring_collector.go#L257-L281):
  the timestamp of the last scrape moves on every scrape, failed ones included. Only `last_scrape_error` tells them apart.
- [digitalocean_exporter 0.6.1 droplet.go, lines 33–44](https://github.com/metalmatze/digitalocean_exporter/blob/0.6.1/collector/droplet.go#L33-L44)
  and [account.go, lines 36–40](https://github.com/metalmatze/digitalocean_exporter/blob/0.6.1/collector/account.go#L36-L40):
  `digitalocean_droplet_up` has `id`, `name` and `region`, the droplet limit has only the target labels.
- [Azure metrics exporter 25.12.0 main.go, lines 190–201](https://github.com/webdevops/azure-metrics-exporter/blob/25.12.0/main.go#L190-L201)
  and [probe_metrics_resource.go, lines 81–88](https://github.com/webdevops/azure-metrics-exporter/blob/25.12.0/probe_metrics_resource.go#L81-L88):
  the Summary observes completed collections. A 15-minute average is not an in-flight
  duration; choose a window longer than the probe interval. The slow fixture completes
  a 400-second collection every 10 minutes, with exporter stats scraped every minute.
- [Thanos v0.42.0 endpointset.go, line 334](https://github.com/thanos-io/thanos/blob/v0.42.0/cmd/thanos/endpointset.go#L334),
  [store.go, line 416](https://github.com/thanos-io/thanos/blob/v0.42.0/cmd/thanos/store.go#L416)
  and [gate.go, line 127](https://github.com/thanos-io/thanos/blob/v0.42.0/pkg/gate/gate.go#L127):
  the querier resolves only `--endpoint` addresses, under `thanos_query_endpoints_`, and the gate histogram has `queries` in its name.
  The ruler reuses the Prometheus rule engine, whose group metrics have `rule_group`.
- [Thanos v0.42.5 receive/handler.go, lines 261–268](https://github.com/thanos-io/thanos/blob/v0.42.5/pkg/receive/handler.go#L261-L268),
  [receive/config.go, lines 332–353](https://github.com/thanos-io/thanos/blob/v0.42.5/pkg/receive/config.go#L332-L353)
  and [replicate/replicator.go, lines 159–162](https://github.com/thanos-io/thanos/blob/v0.42.5/pkg/replicate/replicator.go#L159-L162):
  the last finite bucket is 5 seconds for a receive request (the forward timeout) and 10 seconds for a replication run (the client_golang default).
  A failed read of the hashring file increments the errors and the refreshes, and leaves the reload gauge at 1.
- [Thanos v0.42.5 receive/config.go, line 356](https://github.com/thanos-io/thanos/blob/v0.42.5/pkg/receive/config.go#L356):
  `thanos_receive_hashring_nodes` has one series per hashring `name`, on instances that read a hashring file.
  Every Receive instance serves `thanos_receive_replication_factor`.
- [Loki v4.0.0-rc.7 compactor/metrics.go, line 60](https://github.com/grafana/loki/blob/v4.0.0-rc.7/pkg/compactor/metrics.go#L60):
  1 on the active compactor and 0 on the others. Loki 3 has the same gauge with `boltdb` instead of `tsdb`.
- [dskit ring/ring.go, lines 350–358](https://github.com/grafana/dskit/blob/89b1f36eeaa7/ring/ring.go#L350-L358):
  `loki_ring_members`, `tempo_ring_members` and `cortex_ring_members` (Mimir) count the members of each ring `name` per `state`,
  as seen by the instance.
- [Promtail v3.6.11 client.go, lines 106–110](https://github.com/grafana/loki/blob/v3.6.11/clients/pkg/promtail/client/client.go#L106-L110)
  and [lines 442–471](https://github.com/grafana/loki/blob/v3.6.11/clients/pkg/promtail/client/client.go#L442-L471):
  each push is timed by `host` and `status_code`, and the code is -1 when there is no HTTP response.
- [Cortex v1.22.0 pkg/ring/kv/metrics.go, lines 22–64](https://github.com/cortexproject/cortex/blob/v1.22.0/pkg/ring/kv/metrics.go#L22-L64):
  the KV request duration carries `kv_name`, `operation` and `status_code`. A pod name can only come from the scrape config.
- [Cortex v1.22.0 ring.go, lines 277–282](https://github.com/cortexproject/cortex/blob/v1.22.0/pkg/ring/ring.go#L277-L282):
  Cortex splits `cortex_ring_members` by `zone` as well.
- [dskit runtimeconfig/manager.go, lines 104–109](https://github.com/grafana/dskit/blob/7b333f968c23/runtimeconfig/manager.go#L104-L109):
  Tempo reports the reload of its overrides as a gauge, 0 after a failure, with a `config` label.
- [Mimir 3.2.0 cmd/mimir/main.go, lines 43–44](https://github.com/grafana/mimir/blob/mimir-3.2.0/cmd/mimir/main.go#L43-L44):
  Mimir serves both `mimir_build_info` and `cortex_build_info`. Loki, Tempo and Cortex serve only their own `*_build_info`.
- [Mimir ingester/metrics.go, lines 112–143](https://github.com/grafana/mimir/blob/ce524f73d645/pkg/ingester/metrics.go#L112-L143)
  and [ingester/shipper.go, line 54](https://github.com/grafana/mimir/blob/ce524f73d645/pkg/ingester/shipper.go#L54):
  each instance limit is one series with a `limit` label, and 0 turns it off. Ingested samples have a `user` label, the time of the last upload has none.
- [Grafana Alloy controller/metrics.go](https://github.com/grafana/alloy/blob/main/internal/runtime/internal/controller/metrics.go)
  and [ckit metrics.go](https://github.com/grafana/ckit/blob/main/metrics.go): slow evaluations carry `controller_path`,
  `controller_id` and `component_id`; `cluster_node_*` metrics carry `cluster_name`; `alloy_build_info` has no
  `cluster` or `namespace` label.
- [OpenTelemetry Collector v0.166.0 receiverhelper/obsreport.go, lines 212–213](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.166.0/receiver/receiverhelper/obsreport.go#L212-L213)
  and [v0.167.0 exporterhelper/internal/obs_report_sender.go, lines 114–121](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.167.0/exporter/exporterhelper/internal/obs_report_sender.go#L114-L121),
  both embedded in Alloy: the 3 signals share the same labels, so only the metric name tells them apart. A receiver writes `accepted` and `refused` each time.
  An exporter writes `send_failed` only after a failure, with `error_type` and `error_permanent`.
- [OpenTelemetry Collector v0.165.0 otelconftelemetry/factory.go, lines 49–63](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.165.0/service/telemetry/otelconftelemetry/factory.go#L49-L63)
  and [exporterhelper/metadata.yaml, lines 27–61](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.165.0/exporter/exporterhelper/metadata.yaml#L27-L61):
  the default Prometheus reader on :8888 sets `without_type_suffix`, so the enqueue
  failure counters are exposed as `otelcol_exporter_enqueue_failed_<signal>`, with no `_total`.
- [OpenTelemetry Collector v0.167.0 exporter_obs_metrics.go, lines 32–40](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.167.0/exporter/exporterhelper/internal/queue/exporter_obs_metrics.go#L32-L40):
  the queue size and capacity have `data_type` and `exporter`. Before v0.119.0 the capacity had no `data_type`.
- [OpenTelemetry Collector v0.167.0 memorylimiterprocessor/metadata.yaml, lines 57–73](https://github.com/open-telemetry/opentelemetry-collector/blob/v0.167.0/processor/memorylimiterprocessor/metadata.yaml#L57-L73):
  only the memory limiter refuses data, and its counters are named after it since v0.155.0.
- [Jaeger v2.23.0 http_gateway.go, lines 34–38](https://github.com/jaegertracing/jaeger/blob/v2.23.0/cmd/jaeger/internal/extension/jaegerquery/internal/apiv3/http_gateway.go#L34-L38):
  these are the values of `http_route`. Checked on 14 releases from 2.0.0 to 2.23.0: v2.18.0 drops the `_seconds` and `_total` suffixes, and
  the first bucket of both histograms ends at 5 seconds.
- [jaeger-client-go v2.16.0 metrics.go, lines 48–100](https://github.com/jaegertracing/jaeger-client-go/blob/v2.16.0/metrics.go#L48-L100)
  and [Jaeger v1.64.0 storage/factory.go, line 141](https://github.com/jaegertracing/jaeger/blob/v1.64.0/plugin/storage/factory.go#L141):
  the client metrics start with `jaeger_tracer_`, and each storage backend sets `kind` on `jaeger_storage_*`.
- [postgres_exporter v0.21.1 pg_stat_checkpointer.go, lines 28–50](https://github.com/prometheus-community/postgres_exporter/blob/v0.21.1/collector/pg_stat_checkpointer.go#L28-L50):
  PostgreSQL 17 moved the checkpoint counters to `pg_stat_checkpointer`, so `pg_stat_bgwriter`
  no longer has them. The collector for the new view is disabled by default.
- [Spark 4.2.0 PrometheusResource.scala, lines 48–64](https://github.com/apache/spark/blob/v4.2.0/core/src/main/scala/org/apache/spark/status/api/v1/PrometheusResource.scala#L48-L64):
  both duration metrics are in seconds. The existing lifetime ratio is retained.
- [Graph Node](https://github.com/graphprotocol/graph-node) v0.45.0:
  `ethereum_chain_head_number` has `network`. `deployment_head` adds `deployment` and `shard`, one series per subgraph.
- [vLLM v0.36.0 metrics.py](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/entrypoints/serve/instrumentator/metrics.py):
  prometheus-fastapi-instrumentator counts each request in `http_requests_total` when it ends, with `handler`, `method` and
  `status` (`2xx`). `vllm:generation_tokens_total` has `engine` and `model_name`. A stream that the client gives up counts as
  `2xx`, because the headers were sent before the first token.

`multi-deployment.test.yml` covers grouping across exporters: two deployments share every name and
differ only by `job`, so a broken one must fire alone and healthy ones must stay quiet. Its replica set
label `rs_nm` comes from [percona/mongodb_exporter topology_info.go](https://github.com/percona/mongodb_exporter/blob/main/exporter/topology_info.go).

These are rule-level regressions, not live deployment tests. GitLab histogram emission
and application metrics must be enabled. No producer metrics or bucket boundaries are invented.
