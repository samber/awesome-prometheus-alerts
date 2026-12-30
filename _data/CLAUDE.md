# CLAUDE.md — Alerting rules

Guide for editing `rules.yml`. Project overview: `../CLAUDE.md`. Paths relative to repo root.

## Rules YAML Structure

Services listed in README.md.

`_data/rules.yml` hierarchy:

```
groups:
  - name: "<category>"        # e.g. "Basic resource monitoring"
    services:
      - name: "<service>"     # e.g. "Host and hardware"
        logo: "<path>"             # /images/services/<service-slug>.svg, see naming rule below
        exporters:
          - name: "<exporter>"     # optional, see naming rule below
            slug: "<slug>"          # used for download URLs, kebab-case, unique per exporter
            doc_url: "<url>"        # optional link to exporter docs
            comments:               # optional, exporter-level multiline notes rendered before rules
              "<comment>"
            rules:
              - name: "<alert name>"
                description: "<text>"
                query: "<PromQL>"
                severity: warning|critical|info
                for: "<duration>"   # optional, defaults to 0m
                comments:           # optional, rendered as multiline YAML comments
                  "<comment>"
```

Services grouped in category. Unsure about classification → ask developer.

Rule field order always `name`, `description`, `query`, `severity`, `for`, `comments` (`for` and
`comments` optional, skipped when absent). Strict invariant for every rule in
file, existing or new.

### Rule ordering within an exporter

In each exporter's `rules:` list, order by category, not add date or alphabet. Operator scanning exporter page top-to-bottom should read it like incident triage: "is it up?" before "is it slow?" before "is it running low on something?" before
"is this just an FYI?". Categories, in order:

1. **Availability** — instance/service/cluster down or unreachable: liveness checks (see
   "Service-down pattern" below), `absent()` checks, quorum/leader loss, replication broken/disconnected,
   election/failover/split-brain. Human needs this first: is anyone home.
2. **Resource saturation (USE: Utilization / Saturation / Errors)** — CPU, memory, disk/filesystem,
   network, file descriptors, connection pools. Group by resource (all CPU rules together, then all
   memory, then all disk, etc.), no interleaving — keeps hard
   threshold and predictive/soft-threshold sibling adjacent (e.g. "disk almost full" next to "disk
   predicted to fill within 24h"), not split by unrelated resource's alerts.
3. **Performance and errors (RED: Rate / Errors / Duration)** — latency, error rate, timeouts, queue/lag
   backlog, failed jobs, retries, GC pauses, crash-loop/restart-count alerts. Service up and
   resources look fine, but symptoms show degraded behavior.
4. **Capacity and trend** — non-resource capacity concerns not fitting a specific USE resource:
   backups/snapshots missing or outdated, quota/license nearing limits, long-term growth trends.
5. **Info, security, and config** — config reload failures, certificate/TLS expiry, auth failures,
   security notifications, config-change detections. Usually `severity: info` (see "Severity levels"
   below), read last: awareness-only, not triage priority.

Within category, order by severity (`critical`, then `warning`, then `info`); ties in
same category and severity keep existing relative order, no arbitrary reshuffle.

Mark each category boundary with plain `#` comment (see "Comments" below — source-only
scope, stripped at render, not rule-level `comments:` field) directly above first rule of
category, no blank line before:

```yaml
              #
              # {Category name}
              #
              - name: "<first rule of this category>"
```

Use category name as written above (`Availability`, `Resource saturation (USE)`, `Performance and
errors (RED)`, `Capacity and trend`, `Info, security, and config`). Omit header for category with
no rules in exporter.

Plain `#` note about first rule of category goes between header and rule, never above
header: above, it reads as belonging to previous category.

## YAML Authoring Conventions

Patterns seen consistently across ~940 existing rules in `_data/rules.yml`, not
schema-enforced. Follow for new/edited entries so file stays uniform.

### Naming fields

- `logo`: `/images/services/<service-slug>.svg`, where `<service-slug>` is service `name` lowercased
  with every run of non-alphanumeric chars collapsed to single `-` (e.g. "S.M.A.R.T Device
  Monitoring" → `s-m-a-r-t-device-monitoring.svg`).
- Exporter `name`: GitHub `org/repo` for third-party exporters (e.g. `oliver006/redis_exporter`),
  human label for native/embedded exporters (e.g. `Embedded exporter`, `Embedded exporter (Patroni >=
2.1.0)`), or omitted when only `slug` needed.
- `slug`: kebab-case, unique per exporter, vendor/org-prefixed for third-party exporters (e.g.
  `percona-mongodb-exporter`, `spreaker-pgbouncer-exporter`). Native exporters use `embedded-exporter`;
  when service ships several native variants, disambiguate with suffix (e.g.
  `embedded-exporter-v2`, `embedded-exporter-legacy`).

### Alert naming

- Human-readable, service-prefixed, e.g. `Redis too many connections`, `Host out of memory` — not
  PascalCase alertnames of upstream mixins (site renders PascalCase form separately).
- Use `<Service> down` for canonical liveness check (see "Service-down pattern" below).
- Echo threshold in parentheses when it helps scanning, e.g. `MySQL too many connections (> 80%)`.

### Descriptions and value formatting

- Short factual sentence; put threshold in parentheses when useful.
- Identify instance as `on {{ $labels.instance }}` or `(instance {{ $labels.instance }})`.
- Format `{{ $value }}` with formatter matching unit: `printf "%.2f"` / `printf "%.0f"` for plain
  decimals, `humanize` / `humanize1024` for byte counts (append `B`, e.g. `{{ $value | humanize1024 }}B`), `humanizeDuration`
  for seconds, `humanizePercentage` for 0–1 ratios. See "Descriptions" below for humanizeDuration
  seconds-vs-milliseconds pitfall.

### Service-down pattern

Choose liveness check from what is still emitted while service down; take first step that
applies. Value beats missing-data heuristic: names instance and resolves exactly when service
recovers.

1. Metric still reports value: alert on it per instance. See first three cases below.
2. Every service metric vanishes: alert on disappearance per deployment with `present_over_time()`. See
   "No metric left to read" below.
3. Exporter target itself gone: fall back to `absent(up{job="<job>"} == 1)`.

Use `severity: critical` for every service-down rule, replicated services included. Copied rule can't know
user's redundancy, so user downgrades where lost instance tolerable. Use `warning` only when
crashed component serves no user traffic and its loss breaks nothing by itself.

#### Standalone exporter exposing a reachability metric

Exporter runs as own process (sidecar or standalone) and reports whether it reached service.
Most expose `<prefix>_up` gauge: `mysql_up`, `pg_up`, `redis_up`, `mongodb_up`, `pgbouncer_up`, `phpfpm_up`.

- Write rule pair, exact shape: down rule for steady outage, flapping rule for
  crash-loop.

  ```yaml
  - name: "<Service> down"
    description: "<Service> instance is down on {{ $labels.instance }}"
    query: "<prefix>_up == 0"
    severity: critical
    for: 1m
    comments: |
      1m delay allows a restart without triggering an alert.
  - name: "<Service> flapping"
    description: '<Service> on {{ $labels.instance }} changed state {{ $value | printf "%.0f" }} times in the last 10 minutes.'
    query: "changes(<prefix>_up[10m]) >= 4"
    severity: critical
    comments: |
      Catches a crash-looping service, which the down rule misses because each successful scrape resets its for: timer.
      4 changes means at least 2 down/up cycles in 10m; one outage followed by a recovery counts only 2.
  ```

- Never ship down rule without flapping rule: crash-looping service alternates `0` and `1`, every `1`
  resets `for:` timer, down rule alone never fires.
- Never merge both into one `avg_over_time()` rule: averaged history that reveals crash-loop also delays
  resolution by minutes and fires on first failed scrape of just-appeared target.

- Never add `job` selector: metric name already identifies service, and job names differ between
  environments.
- Never substitute `up{job=...} == 0` or `absent(up{job=...})`: both watch exporter process, not
  service.
- Without `<prefix>_up`, search exporter source for another metric reporting failed connection or health
  check, use it in same shape:
  - Opt-in metric: NATS exporter `-healthz` flag enables `gnatsd_healthz_status_value`. State flag in
    `comments:`.
  - Per-collector metric: pin label to collectors enabled by default, merge them when several fit, e.g.
    `min without (collector) (elasticsearch_scrape_success{collector=~"cluster-health|cluster-info"}) == 0`.
  - Inverted polarity: alert on failure value, e.g. `jmx_scrape_error == 1`. `changes()` needs no inversion.
  - Label that flips with state: each raw series stays constant, so `changes()` sees nothing. Aggregate the
    label away in a subquery, e.g. `changes((max without (value) (gnatsd_healthz_status_value))[10m:]) >= 4`.
- Confirm in source metric keeps being emitted while service down. Metric that vanishes
  instead can never match `== 0`.

Why it works: exporter keeps answering scrapes while service down, so gauge drops to `0` for
that one instance instead of vanishing. Target-level `up` series can't make this distinction (see
"Query design" below). `changes()` counts down/up transitions, so crash-loop crosses threshold while
single outage, or new target failing first scrapes, doesn't.

#### Embedded exporter of a clustered service

Service process serves `/metrics` itself (e.g. etcd, Consul servers, Ceph, Nomad, Patroni), so dead
member exposes nothing; only `up` could see it.

- Detect lost member from surviving peers' view of cluster: leader presence, quorum, member or node
  count. Examples: `etcd_server_has_leader == 0`,
  `count by (job) (ceph_osd_up == 0) / count by (job) (ceph_osd_up) >= 0.1`.
- Compare against member count service reports itself (configured peers, raft voters). Fall back to
  hard-coded count only when none exists, and flag as knob in `comments:`.
- Never use `up{job=...} == 0` to detect lost member.

Why it works: surviving peers keep reporting, so lost member shows as metric value, not vanished series.
Metric name identifies service, so no `job` selector needed.

#### Standalone exporter that fails with the service

Exporter answers HTTP 5xx or exits when it can't reach service (e.g. `snmp_exporter`,
`vmware_exporter`, `prometheus-pve-exporter`, `apcupsd_exporter`). Target's own `up` then carries
service state.

- Use `up{job="<job>"} == 0` and its flapping rule `changes(up{job="<job>"}[10m]) >= 4`.
- Pick matcher of every `job` selector in file from how service is deployed:
  - Official Helm chart exists: match job names it produces, e.g. `job=~".*snmp.*"` for
    `<release>-prometheus-snmp-exporter`. Use an equality matcher only when the chart fixes the name, e.g.
    `job="cert-manager"`. Add the Helm-chart boilerplate from "Reusable boilerplate comments" below.
  - No official chart, but de facto standard deployment names job (community chart, upstream manifests,
    Omnibus package): match it the same way, and name that deployment in the comment.
  - Neither: use equality matcher, never regex, add job-selector boilerplate, so user renames the
    job.
- Read job name from chart templates: ServiceMonitor uses Service name, unless its `jobLabel` names
  label the Service carries. PodMonitor uses `<namespace>/<podmonitor>`. `relabelings` entry on `job` wins.
- Confirm in source that failed collection fails scrape. Exporter answering HTTP 200 with missing
  series keeps `up` at `1`: use "No metric left to read" instead.

Why it works: failed scrape sets `up` to `0` while target stays declared, so alert names
instance. Chart fixes job naming, so regex built from templates matches out of box. Without
chart, regex only guesses job name: can silently match nothing, or unrelated jobs.

#### No metric left to read

Nothing reports loss: whole embedded cluster down, non-clustered embedded service down, or
standalone exporter drops service series without exposing reachability metric.

- Alert when recently seen service metric is gone from deployment. This variant groups by `job` only:

  ```promql
  group by (job) (present_over_time(etcd_server_has_leader[1d]))
  unless on (job)
  group by (job) (etcd_server_has_leader)
  ```

- Choose grouping by what `instance` means for tool; use same labels in both `group by` and `on`:
  - Stable address naming one deployment (one exporter per cluster or account, several in one job, e.g. multiple
    Cloudflare exporters): group by `(job, instance)`. Grouped by `job` only, the others hide a vanished one.
  - Address changing on reschedule (Kubernetes pods), or one member of cluster (etcd): group by `job` only.
    A per-instance presence check fires on normal cloud churn.
  - State in `comments:` which label to change for other setup: add `instance` when each instance is its own
    deployment, or remove it when instances are rescheduled pods.
- Use same service metric on both sides, never `up`: standalone exporter keeps `up == 1` while
  service series vanish.
- State in `comments:` that alert resolves itself once outage outlasts `[1d]` window.
- When exporter target itself gone, add `absent(up{job="<job>"} == 1)` with `for: 5m`. Flag job
  name as knob in `comments:`.

Why it works: `present_over_time()` remembers which deployments emitted metric, so vanished deployment
appears in difference without hard-coding `job` or `instance`. Prometheus sets both labels on every scraped
series, so join works with either grouping.

### Version differences

- Most rules of block break: create new exporter block with own `slug` and version in `name`,
  e.g. `Embedded exporter (HAProxy >= v2)`, `Embedded exporter (legacy, <v2)` (Jaeger).
- State cut-off release date in exporter-level `comments:` of split blocks only, never later minor's date:
  `Traefik 2.0.0, the cut-off between the v1 and v2 rules, was released on 2019-09-16.`
- Few rules break (series name, label name or label value): keep one block, then pick one per rule:
  - Label value: match both with regex, e.g. `{state=~"<old>|<new>"}`.
  - Series or label name: join both with `or`, e.g. `rate(<old>[5m]) > N or rate(<new>[5m]) > N`.
  - Query too long or `or` unsuitable: duplicate rule, suffix name with version, e.g. `(v1)`.
- State in rule-level `comments:` which version uses which name or value, and cut-off release date
  (YYYY-MM-DD), on each regex, `or` or duplicated rule.
- Put full expression and comparison inside each `or` operand, ratios included. Else old series
  can mask new one (see "Query design" below).
- Never write `absent(<old>) or absent(<new>)`: always fires when only one name exists. Use `absent(<old> or <new>)`.

### Reusable boilerplate comments

Reuse verbatim where they apply, don't reword:

- Restart tolerance: `1m delay allows a restart without triggering an alert.`
- Flapping rule: the two `comments:` lines of flapping rule in "Service-down pattern" above.
- Job selector: `Replace job="<job>" with the actual job name in your Prometheus configuration.`
- Workload selector (any hard-coded `deployment=`, `namespace=`, `container=`... value): name each label to change,
  e.g. `Replace deployment="istio-ingressgateway" and namespace="istio-system" with the names of your ingress gateway deployment.`
- Selector value set by official Helm chart or de facto standard deployment (`job`, or workload label): keep
  value and name source, e.g.
  `job=~".*snmp.*" matches the official prometheus-snmp-exporter Helm chart. Adjust it if you deploy otherwise.`
- Arbitrary/workload-dependent threshold: `Threshold of X is arbitrary. Adjust ... to your workload.` (or
  `... is a rough default. Adjust based on your workload.`) — see "Thresholds" below for when to add.

## Contributing Rules

All rule changes go in `_data/rules.yml`, following field order and patterns in "Rules YAML Structure" and "YAML Authoring Conventions" above, validated per "Query Validation" and cross-checked against "Common Review Pitfalls" below. Never modify files in `dist/` — auto-generated on merge.

Every new exporter block ships with its Docker Compose stack in same PR, except SaaS platform. See `test/fixtures/CLAUDE.md`.

When rule change adds `test/<service>.test.yml` fixture, document producer contract in `test/README.md`:

- Insert entry at position of its exporter in `_data/rules.yml` (category, then service, then exporter order). Example: `mysqld_exporter` (MySQL) goes between `dcgm-exporter` (NVIDIA GPU, earlier category) and `CloudNativePG` (same category, listed after MySQL).
- Never append to end of list: concurrent PRs then edit same lines and conflict on every rebase.

## Query Validation

- When adding or updating alert, verify PromQL query references metric series that actually exist in related exporter. Check exporter docs or source to confirm series names.
- If newer exporter version deprecates or removes series, support both old and new names per "Version differences" above. Keep old name for users on older releases, state version and cut-off release date (YYYY-MM-DD) in `comments:`. Known examples: `kube_hpa_*` renamed to `kube_horizontalpodautoscaler_*` in kube-state-metrics 2.x; node-exporter CLI flags get renamed across versions.
- When writing or reviewing query, search internet (exporter docs, GitHub issues, changelogs) to validate correctness and catch outdated series names. Unsure about metric name → always search internet to confirm it exists and is spelled correctly before using.
- Watch metric naming conventions: many exporters add `_total` suffixes for counters and `_seconds_total` for time-based counters. Verify exact name from source, not just docs. Known examples: Spark's PrometheusResource adds `_total` and `_seconds_total` suffixes (e.g., `metrics_executor_failedTasks_total`, not `metrics_executor_failedTasks`); Oracle's `oracledb_sessions_value` not `oracledb_sessions_activity`.
- Verify every label in selectors, `by()`, `on()`, `group_left` and `{{ $labels.xxx }}` template variables actually exists on the very metric it's read from. Check exporter docs or source for exact label names. Only exceptions: `job` and `instance`, which Prometheus always sets. Known examples: cloudflare/ebpf_exporter uses `id` not `name` for programs, and `config` not `name` for decoder errors.
- When metric uses info-style patterns (value always 1, info in labels), `== 0` never true — metric simply won't exist. Use `absent()` instead. Known examples: `ebpf_exporter_enabled_configs`, `istio_build`. Also defeats range functions: `avg_over_time(istio_build[1m]) < 1` can never fire, since every sample in window is `1` until series vanishes and expression returns no data at all.
- Single metric name can mix counters and gauges, discriminated by label — exporter's declared type then meaningless, correctness rests entirely on label selector. Known example: `couchdb_replicator_jobs` / `couchdb_replicator_connections` (gesellix exporter declares both `GaugeVec`, but CouchDB's `stats_descriptions.cfg` types them per `metric` label): `crashes`, `starts`, `stops`, `adds`, `removes`, `owner_crashes`, `worker_crashes` are counters (use `rate()`/`increase()`), while `running`, `pending`, `total`, `crashed` are gauges (compare directly). `increase(couchdb_replicator_jobs{metric="running"}[5m])` would be silently wrong; neither exporter nor promtool would catch it.
- Some metrics version-dependent. Renamed or removed in newer version → add comment noting version requirement. Known examples: `go_memstats_gc_cpu_fraction` removed in client_golang v1.12+; `traefik_config_reloads_failure_total` removed in Traefik v3 with no replacement.
- Verify metric unit before setting thresholds. Some use milliseconds while descriptions assume seconds. Known example: Keycloak's `keycloak_request_duration` is in milliseconds, so `> 2` means 2ms not 2s. node_exporter hwmon exports `node_hwmon_temp_alarm` raw (0 or 1) but scales `node_hwmon_temp_crit_alarm_celsius` by 0.001, so test `> 0`, never `== 1`.
- Some exporters expose labels differing between services even within same ecosystem. Known example: OpenStack Neutron uses `adminState="up"` while Nova and Cinder use `adminState="enabled"`.
- When official mixin exists for service, compare thresholds and time windows against it. Known deviations to watch: Mimir store-gateway sync uses 1800s (not 600s), Mimir compactor skipped blocks uses `[24h]` (not `[5m]`), Tempo normalizes outstanding blocks per worker.

## Common Review Pitfalls (learned from PR history)

Most frequent issues raised in code review on this repo:

### Severity levels

- `critical` = needs immediate human attention. Don't use for informational/security notifications.
- `warning` = needs attention soon, not urgent.
- `info` = awareness only (e.g., config changes, underutilized resources).
- Auth failures, security notifications, config-change detections typically `info`, not `critical`.

### `for` duration

- Omit `for` when default (0m) is intentional and appropriate — don't add `for: 0m` explicitly.
- Add `for` duration (e.g., `for: 2m` or `for: 5m`) to tolerate brief unavailability from restarts or transient spikes. Most "service down" rules should have at least `for: 1m`–`2m`.
- Don't blanket-change all `for: 0m` to `for: 1m` — depends on alert semantics and range window in `increase()`/`rate()`.

### Query design

- Prefer symptom-based over cause-based alerts to reduce alert fatigue. Example: "service is unreachable" beats "specific internal counter changed". Heap object count, allocation rate, free heap slots are causes, not symptoms — prefer GC duration, latency, or error rate alerts.
- No unnecessary aggregation (`avg()`, `avg_over_time()`) on metrics local to single node/instance. Aggregate only when alert is cluster-wide.
- Report each deployment on its own. Same exporter often runs in several jobs or instances, and aggregation dropping their labels lets healthy one hide broken one (`max`, `sum`), or makes healthy ones fire together (`count(redis_instance_info{role="master"}) > 1`).
  - Map layers first: one Prometheus server scrapes several jobs, job several instances, and instance may report several nodes (e.g. postgres_exporter watching several PostgreSQL nodes).
  - Count service discovery as one more layer of abstraction and aggregation: it chooses which targets share `job`, and relabeling can rewrite `job` and `instance`.
  - Name observed object (cluster, pool, node), then group by labels identifying it: `job`, `instance`, node label. Adapt to each exporter and question.
  - Give every aggregation `by()`, start it with `job`.
  - Order labels in `by`, `without`, `on`, `ignoring`, `group_left` and `group_right`: `job`, `instance`, cluster labels (any name containing `cluster`), `namespace`, then rest in author's order.
  - Never add or remove label to satisfy this order: it only sorts labels already there.
  - Never group or join by any label (e.g. `namespace`, `pod`) unless exporter sets it on that very metric, even for Kubernetes-only tools. Check docs or source. Only exceptions: `job` and `instance`, which Prometheus always sets.
  - Keep identity labels exporter sets itself: `cluster` on Vault, `cluster` on Elasticsearch and Pulsar, `server_id` on NATS, `server` on postgres_exporter custom queries. Find them in exporter docs or source: no need to start exporter.
  - When only info metric carries identity label, join it: `x * on (job, instance) group_left (rabbitmq_cluster) max by (job, instance, rabbitmq_cluster) (rabbitmq_identity_info)`.
  - Embedded exporter: expect one node per instance most of time, so `(job, instance)` identifies node.
  - Standalone exporter: check whether one instance reports several nodes. If so, `instance` names exporter: add node label exporter sets, e.g. `server`.
  - Add `instance` when each instance stands alone: databases, and exporters each watching one whole cluster (Kafka, Solr). Omit when value only makes sense across members (quorum, leader count, replicas of one service).
  - Sum replicas of proxy (HAProxy, Nginx, Traefik): group by `job` and pool name (`backend`, `proxy`, `service`, `host`), never `instance`, unless measuring single proxy metric.
  - Drop `job` when compared series come from several jobs of one deployment (`kubernetes_build_info`, `gitlab_build_info`, Tempo blocklist).
  - Put same labels in every `on()`. Else two replica sets both named `rs0` abort rule with `many-to-many matching not allowed`.
  - Never use `count(...) or vector(0)` to detect missing member: `vector(0)` carries no labels, can't name deployment. Use `group by (<labels>) (x) unless group by (<labels>) (x{role="master"})`.
  - Skip these labels only when grouping label already globally unique, e.g. Cloudflare `zone`.
  - Test with two deployments sharing same names, one healthy and one broken: exactly one alert must fire.
- Before writing `max by (...)` / `min by (...)`, check whether metric's own labels already identify single instance. If so, aggregation collapses nothing and only drops `instance` — label naming pod to fix. Known example: `tempo_ingest_group_partition_lag_seconds` carries only `group` and `partition`, and Tempo derives `group` from StatefulSet prefix and `partition` from pod ordinal, so `(group, partition)` is already one pod. Aggregate only to cross instances on purpose (e.g. `min by (job, partition)` across zones meaning "every owner is lagging").
- Never combine `avg_over_time()` (or any `*_over_time()` smoothing) with `for:` — declares same window twice. Pick one by metric behavior:
  - Metric swings and dips below threshold within interval → use `avg_over_time()`. `for:` requires _continuous_ breach, so every dip resets timer and alert never fires.
  - Metric not expected to vary much → use `for:`. Cheaper, keeps raw current value, which `avg_over_time()` obscures.
- Use `*_over_time()` sparingly: loads every sample in range window, far costlier than `for:` on raw gauge. Only when volatility above demands it.
- For projection alerts ("resource X exhausted in N days", typically `predict_linear()`), fit trend over multi-day window (e.g. `[3d]`/`[7d]`), not hours — short window lets transient spike or daily cycle dominate slope, producing wild over/under-estimates. Set lead time generously: project at least 4 days ahead of critical point (e.g. `predict_linear(node_filesystem_avail_bytes[3d], 4 * 24 * 3600) < 0`), so breach forecast landing on weekend or public holiday still surfaces while team around to act.
- Remove unnecessary label filters (e.g., `job="cassandra"` or `cluster=~".*"`) adding noise without value.
- Verify comparison operators match intent — e.g., "high snapshot count" must use `> N`, not `< N`.
- Never test emptiness with `count by (job) (...) == 0` or `count by (job) (x{state="ok"}) < 1`: `count()` over empty set returns no series, not `0`, so rule never fires. Aggregate gauge keeping series per member instead, e.g. `max by (job, service) (traefik_service_server_up) == 0`.
- When dividing counters (e.g., error rate = errors / total), guard against division by zero with `and total > 0` or filter appropriately. Most common issue in new PRs — check every ratio query.
- Filter out system/template databases explicitly in DB queries (e.g., PostgreSQL: add `datid!="0"` alongside `datname!~"template.*|postgres"`).
- Never use `rate()` on gauge — use `deriv()`. `rate()` is for monotonically increasing counters only.
- `_total` suffix doesn't make metric a counter. Several exporters expose gauges under `_total` name; wrapping those in `rate()`/`increase()` is the bug, direct comparison correct. Decisive check in source: `Inc()` paired with `Dec()` (or `.Set()`), and `GaugeValue`/`NewGaugeVec` declaration. Known examples: `argocd_repo_pending_request_total` (`NewGaugeVec`, `Inc()`/`Dec()` — count of currently-pending requests, drains when locks release), `phpfpm_processes_total{state=...}` (`prometheus.GaugeValue`).
- Conversely, never use `deriv()` or `delta()` on cumulative counter, even if exporter declares it `untyped`. Only reliable counter-vs-gauge test: does it monotonically increase and reset on restart — not just declared type. Known untyped metrics with counter semantics: `node_vmstat_*` (e.g., `node_vmstat_pgmajfault`, `node_vmstat_oom_kill`) from node_exporter (cumulative values from /proc/vmstat — official node_exporter mixin uses `rate()`); MySQL `SHOW GLOBAL STATUS` variables via mysqld_exporter (e.g., `mysql_global_status_slow_queries`, `mysql_global_status_innodb_log_waits`, `mysql_global_status_questions` — all monotonically increasing, use `rate()`/`increase()`); `systemd_socket_refused_connections_total`, declared outright `GaugeValue` while sibling `systemd_socket_accepted_connections_total` — same D-Bus `uint32`, read on adjacent line — is declared `CounterValue`.
- PromQL never reads declared `# TYPE` at query time: `rate()`, `increase()`, `delta()` and `deriv()` only see float sample values. "Exporter declares it a gauge, therefore `delta()`" is non-sequitur — declaration can't make `deriv()` correct. Decide from behaviour (monotonic + resets on restart), then pick function. Matters because wrong choice fails _silently_: `deriv()` approximates counter slope fine in steady state, only goes negative across reset — i.e. alert breaks exactly when it should fire (reboot, service restart).
- When using `increase()` for ratios, prefer `rate()` — `increase()` can give incorrect results when counters reset mid-window.
- When filtering gRPC error codes, don't use `grpc_code!="OK"` — includes normal app responses like `NotFound`, `AlreadyExists`, `Cancelled`. Filter to actual errors: `grpc_code=~"Internal|Unavailable|DeadlineExceeded|ResourceExhausted|Aborted|Unknown"`.
- When computing ratios with `rate()` on metric already a normalized rate (e.g., Oracle's `v$waitclassmetric`), `rate()` computes rate-of-change of a rate, not meaningful.
- When multi-label metric is used in binary operation with metric having fewer labels, use `ignoring(extra_label)` to avoid join failures. Known example: `systemd_unit_tasks_current / ignoring(type) systemd_unit_tasks_max`.
- Never write `rate(a) or rate(b)` to mean "a or b is happening". `rate()` drops `__name__`, so both operands get identical label sets, and `or` keeps only right-side elements with _no_ match on left — i.e. silently discards `rate(b)` entirely, degenerating into `rate(a)`. Worse when `a` always present (Vault increments `vault_audit_log_request_failure` on every request, with `0.0` on success, so masking branch always taken). Compare each side against threshold _before_ `or`: `sum(rate(a[5m])) by (job, instance) > 0 or sum(rate(b[5m])) by (job, instance) > 0`. Note `sum(rate({__name__=~"a|b"}[5m])) by (job, instance)` doesn't work either — errors with "vector cannot contain metrics with the same labelset".
- When query groups by labels (e.g., `by (job, le, worker)`), consider cardinality — hundreds of label values means hundreds of independent alerts.
- Ensure `{{ $value | humanizeDuration }}` only used on values in seconds. If metric in milliseconds, divide by 1000 first or use `{{ $value | humanize }}ms`.
- Avoid `up{job=~"exporter-name"} == 0` to detect service down. With service discovery or job reaching multiple targets, disappeared target makes `up` series stale and vanish rather than drop to 0, so alert never fires. Prefer application-level or cluster-level metrics (e.g., "number of consul cluster members < 3", "PostgreSQL primary node absent"). Exception: exporter that fails scrape whenever service unreachable, where `up{job="<job>"} == 0` is service signal (see "Standalone exporter that fails with the service").
- `absent(up{...} == 1)` is **not** instance of rule above — it is the fix. `absent()` fires _because_ series vanished, the failure mode `== 0` misses. Actual limitation differs: cluster-wide (fires only once every matching target gone) and can't name failing instance. To alert on one specific job/instance disappearing instead of whole cluster going dark, pin identity into selector as equality matcher (e.g. `absent(up{job="x", instance="y"})`) — also the only labels `absent()` propagates onto resulting alert. So one `absent()` rule covers exactly one job/instance combination; environment tracking several jobs/instances individually needs roughly as many `absent()` rules. Always pair `absent()` with `for:` (e.g. `for: 5m`) so it doesn't fire on Prometheus's own startup, before first scrape populates series.

### Thresholds

- Not every threshold deserves "rough default, adjust to your workload" `comments:` note — add only when _right value_ depends on something external to server/cluster hardware sizing. Test: "would bigger or smaller server/cluster change right value?" If no, skip — covers ratios/percentages of resource's own capacity (connection-pool %, heap %, error-rate ratio, node-down %), self-normalizing and valid at any scale, and occurrence-counts of event that should never repeat (`> 0` alarms, "job lost", "node offline", structural mismatches), bad regardless of scale. Add only when value tracks traffic composition, business exposure, or external plan/commitment, and name that variable specifically, not generic "adjust to your workload." Known no-comment examples: MySQL connections > 80%, Flink JobManager / HBase Region Server heap > 90%/80%, Ceph OSD-down >= 10%, host NIC transmit-error rate > 1%, PHP-FPM max-children-reached 3x/5m — all size-invariant. Known comment-needed examples: Nginx/Traefik 4xx rate > 5% (client-error rate varies by app: bots, rate limits, API misuse), Cloudflare threat count > 3/5m (scales with app popularity/exposure, not server size), JVM objects-pending-finalization > 1000 (depends on app's allocation pattern and heap size), SpeedTest download < 100 Mbps (tied to user's ISP plan, not hardware).
- HTTP/RPC error-rate ratios split further, though both look like "ratio tracking traffic composition" at first: **5xx** (or generic infra-fault codes/results — gRPC `Internal`/`Unavailable`/`DeadlineExceeded`/`Unknown`, `result="error"`, KV-store/backend "too many failed X") should be ~0% regardless of infra — server-side faults, not client behavior, so skip comment. **4xx** (client-driven) rates genuinely vary — add comment naming concrete causes: bots, API misuse, rate limits (429s), short-lived token expiry (401s), malformed clients/scanners. Ratio mixing both in one query (e.g. `status_code=~"4xx|5xx"`) still needs comment, but say so explicitly instead of picking one framing. Latency thresholds (ms/s, percentiles) not self-normalizing either — acceptable latency varies by route and SLA, so comment there too, e.g. "acceptable latency varies by route and your SLA — adjust based on your baseline."
- Boolean/complete-failure checks (`== 1` meaning 100% failure, or ratio that can only be 0 or 1) aren't graduated thresholds — nothing to tune, skip comment, like any other occurrence/state detector. Also skip ratio already a percentage of metric's own configured limit (e.g. `inflight_requests / max_inflight_requests_limit * 100 > 80`) even if query contains traffic-sounding word like "request" — self-normalizing like other capacity ratios (MySQL connections, heap %), not traffic-composition-dependent.
- When metric is defined relative to config value operator controls (e.g. `phpfpm_slow_requests_total` counts requests exceeding operator-set `request_slowlog_timeout`), don't frame comment as "adjust this ratio to your workload" — name actual config knob, e.g. "if this fires too often or too rarely, tune request_slowlog_timeout rather than this ratio threshold."
- Prefer relative (proportional) thresholds over absolute. Rules get copied into many environments mixing clusters of same technology at wildly different scales, so absolute value fitting one deployment is wrong for next. Express threshold as fraction of capacity, budget, or reference series query itself carries, so it self-adjusts:
  - Saturation → compare against resource's own limit/capacity, not hard-coded amount: `node_network_transmit_bytes_total` rate vs `node_network_speed_bytes` (fire at 80% of link speed, not "> 100MB/s"); connections vs `max_connections` (fire at > 80% of available slots, not "> 500"); used vs total for memory/disk/file-descriptors/pool slots.
  - Flow balance → compare two sides of pipeline instead of thresholding one: queue backing up when consumption stays below ~75% of production for sustained window, which generalizes across throughputs where fixed backlog count wouldn't.
  - Error ratio → threshold failure fraction, not raw count: alert when more than 5% of requests through proxy error out (`sum by (job) (rate(errors[5m])) / sum by (job) (rate(total[5m])) > 0.05`, guarding denominator per ratio rule in "Query design"), so it holds at 10 or 10,000 req/s, where fixed "> N errors/s" would fire constantly on busy node and never on quiet one.
  - No capacity series → percentage/ratio still more portable than raw count.
    Absolute thresholds acceptable only when metric has workload-independent meaning (latency in seconds, error ratio, TLS days-to-expiry).
- Alternatively, encode service-level objective directly as threshold when service has one: e.g. cap replication lag at 10s, p99 latency at target, error budget burn rate. SLO is portable: expresses acceptable user-facing outcome, not infrastructure size.
- When PR threshold values seem unreasonable (too high or low), challenge with real-world reasoning or exporter docs.
- Watch for thresholds so high they catch only catastrophes and miss real problems. Examples: Go goroutine spike at 100/s (misses gradual leaks), Ruby major GC at 5/s (only fires if app non-functional), Python gen2 GC at >1/s (extremely rare).
- Watch for thresholds firing on normal healthy operation. Examples: Memcached at 90% memory is desired (it's a cache), Flink TaskManager at 90% JVM heap is normal, cache hit rate < 80% common for cold caches.
- SNMP bandwidth utilization: `ifSpeed` (Gauge32) maxes at ~4.29 Gbps. For 10G+ interfaces, use `ifHighSpeed * 1000000`.
- For alerts using `> 0` on counters with `rate()` or `increase()`, consider whether single event truly warrants alerting. Usually small threshold (e.g., `> 0.05` for rate, `> 3` for increase) better separates real problems from transient noise.
- Checking cumulative total metric (resets only on process restart) with `> 0` → alert fires permanently after first occurrence, never resolves. Always wrap in `increase()` or `rate()` to detect new events. Known example: `opensearch_circuitbreaker_tripped_count > 0` fires forever after first circuit breaker trip.

### Comments

Three distinct scopes — don't confuse:

- Plain YAML `#` comments: source-only, for contributors reading/editing file. Stripped at parse time, never shown on site. Used for file-level notice at top of `_data/rules.yml` and occasional in-file section headers.
- Rule-level `comments:` field: rendered as `#` comment in copy-pasteable snippet for that one rule. Use for non-obvious PromQL logic, threshold rationale, or rule-specific edge case — not restating description.
- Exporter-level `comments:` field: rendered once before all rules under exporter. Use for exporter-wide notes (version requirements, known quirks, setup prerequisites) instead of repeating on every rule. Don't state the obvious (e.g. "these metrics are specific to exporter X" — `name`/`doc_url` already say that).

Split between two `comments:` fields and plain `#` comment is by audience, not importance. Ask who needs note:

- Operator copying snippet, to run or tune alert (threshold rationale, version requirement, caveat changing how they read alert) → rule-level `comments:` field.
- AI agent adapting rule into another project's alerting config — same audience as operator, but likelier to act on note unattended. Flag values downstream project likely needs to customize: `job=`/`instance=` label selectors, hard-coded workload names (`deployment=`, `namespace=`, `container=`...; value set by official Helm chart or de facto standard deployment stays, its comment names it), range windows, and thresholds clearing bar in "Thresholds" below (not every threshold — see there for which warrant note) — so agent knows exactly which knobs to turn → rule-level `comments:` field.
- Next contributor or reviewer editing file, so they don't "fix" already-correct rule → plain `#` comment. Anything that would be noise in copy-pasted Prometheus config belongs here. Typical case: recording metric is gauge despite `_total` suffix, so nobody wraps it in `rate()` later (see `argocd_repo_pending_request_total` and `phpfpm_processes_total` rules).

Explain non-obvious query shape in rule-level `comments:` field: operator or agent copying rule would
otherwise "simplify" it and bring bug back. Recurring cases:

- `max` instead of `count`: `count()` counts series, not values, returns no series for empty group. So
  `count by (job, service) (x) == 0` is never true, and `count by (job) (x{state="active"}) < 1` vanishes once no
  member active.
- `max by (job, service) (x) == 0` keeps one result per group while any member reports, reads `0` once every member
  down. Known fixes: `traefik_service_server_up`, `solr_collections_replica_state`.
- Subquery around label flipping with state: see `changes()` bullets in "Service-down pattern".

Place plain `#` comment directly above rule it concerns, never above category header that would separate them.

Rule or exporter block may have only **one** `comments:` key. YAML silently discards first with duplicate keys in same mapping — merge paragraphs into single `comments:` field using multiline `|` block scalar.

### Descriptions

- Keep short, factual, actionable.
- Include what is happening ("Disk is almost full") and why it matters or what to check.
- Use `{{ $labels.instance }}`, `{{ $value }}`, other template variables when useful.
- Description says "average" but query uses `histogram_quantile(0.95, ...)` → fix description to say "p95" (or vice versa).
- When alerting on possibly unintuitive rates or ratios, include `{{ $value }}` in description so operators see actual number.

### Structure

- Some services have multiple exporters (e.g., MongoDB has `percona/mongodb_exporter` and `dcu/mongodb_exporter`). Place rules under correct exporter.
- Search for duplicates before adding rule — similar alert may exist under different exporter or with different thresholds.
- `slug` field must be unique per exporter; used for download URLs.

## Reference Sources for Cross-Checking Alerts

Use these to criticize and validate PromQL queries, compare thresholds, find inspiration for new rules.

Everytime you consume external resource to change PromQL query, compare before/after and explain why you think external source is right.

### Official project mixins (alerts maintained by the project itself)

- https://github.com/prometheus/node_exporter/tree/master/docs/node-mixin/alerts
- https://github.com/prometheus/prometheus/tree/main/documentation/prometheus-mixin
- https://github.com/prometheus/alertmanager/tree/main/doc/alertmanager-mixin
- https://github.com/prometheus/snmp_exporter/tree/main/snmp-mixin
- https://github.com/prometheus/mysqld_exporter/tree/main/mysqld-mixin
- https://github.com/prometheus-community/postgres_exporter/tree/master/postgres_mixin
- https://github.com/prometheus-community/elasticsearch_exporter (mixin via Grafana docs)
- https://github.com/etcd-io/etcd/tree/main/contrib/mixin
- https://github.com/thanos-io/thanos/tree/main/mixin (also: examples/alerts/)
- https://github.com/grafana/loki/tree/main/production/loki-mixin (also: promtail-mixin/)
- https://github.com/grafana/mimir/tree/main/operations/mimir-mixin
- https://github.com/grafana/tempo/tree/main/operations/tempo-mixin
- https://github.com/grafana/grafana/tree/main/grafana-mixin
- https://github.com/ceph/ceph/tree/main/monitoring/ceph-mixin (in-tree; also https://github.com/ceph/ceph-mixins)
- https://github.com/jaegertracing/jaeger/tree/main/monitoring/jaeger-mixin
- https://github.com/kubernetes-monitoring/kubernetes-mixin (includes runbook.md)
- https://github.com/kubernetes/kube-state-metrics/tree/main/jsonnet/kube-state-metrics-mixin
- https://github.com/prometheus-operator/prometheus-operator/tree/main/jsonnet/mixin
- https://github.com/prometheus-operator/kube-prometheus
- https://github.com/cortexproject/cortex-jsonnet
- https://github.com/gluster/gluster-mixins

### Standalone mixin repositories

- https://github.com/povilasv/coredns-mixin
- https://github.com/adinhodovic/rabbitmq-mixin
- https://github.com/adinhodovic/blackbox-exporter-mixin
- https://github.com/adinhodovic/django-mixin
- https://github.com/adinhodovic/argo-cd-mixin
- https://github.com/adinhodovic/ingress-nginx-mixin
- https://github.com/adinhodovic/kubernetes-autoscaling-mixin
- https://github.com/metalmatze/kube-cockroachdb (CockroachDB on Kubernetes)
- https://github.com/bitnami-labs/sealed-secrets (sealed-secrets mixin)
- https://github.com/lukas-vlcek/elasticsearch-mixin (includes runbook.md)
- https://github.com/opensearch-project/opensearch-prometheus-exporter (OpenSearch exporter — check metric names here)
- https://github.com/adinhodovic/postgresql-mixin
- https://github.com/imusmanmalik/cert-manager-mixin
- https://gitlab.com/uneeq-oss/cert-manager-mixin (alternative cert-manager mixin)
- https://github.com/uneeq-oss/spinnaker-mixin
- https://github.com/metalmatze/slo-libsonnet (SLO alerting/recording rules generation library)

### Grafana jsonnet-libs (93 mixins — browse for specific services)

- https://github.com/grafana/jsonnet-libs
- Notable mixins with alerts: consul, memcached, elasticsearch, haproxy, clickhouse, opensearch, redis, mongodb, kafka, nginx, rabbitmq, jvm, vault, envoy, istio, jenkins, caddy, cloudflare, docker, traefik, windows, snmp, argocd, nomad, pgbouncer, minio, ceph, and 60+ more.

### Mixin aggregators

- https://monitoring.mixins.dev/ (central registry of all monitoring mixins)
- https://github.com/monitoring-mixins/website/blob/master/mixins.json (machine-readable list of all mixins with source URLs)
- https://github.com/nlamirault/monitoring-mixins (hub aggregating many mixins)

### GitLab monitoring & infrastructure

- https://gitlab.com/gitlab-com/runbooks (GitLab.com SRE runbooks — production alert rules, runbook docs, alertmanager config)
- https://gitlab.com/gitlab-com/runbooks/-/tree/master/mimir-rules (production Mimir alerting rules organized by tenant/environment)
- https://gitlab.com/gitlab-com/runbooks/-/tree/master/mimir-rules-jsonnet (jsonnet sources for GitLab alerting rules)
- https://gitlab.com/gitlab-org/omnibus-gitlab/-/tree/master/files/gitlab-cookbooks/monitoring/templates/rules (default Prometheus rules shipped with GitLab Omnibus)

### Community alert collections

- https://github.com/jpweber/prometheus-alert-rules
- https://github.com/bdossantos/prometheus-alert-rules
- https://github.com/giantswarm/prometheus-rules
- https://github.com/last9/awesome-prometheus-toolkit
- https://github.com/warpnet/awesome-prometheus (meta-list of Prometheus resources)
