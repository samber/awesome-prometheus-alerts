# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A curated collection of ~940 Prometheus alerting rules covering 90+ services across 100+ exporters, organized in categories: basic resource monitoring (Prometheus, host/hardware, SMART, Docker, Blackbox, Windows, VMware, Netdata), databases (MySQL, PostgreSQL, Redis, MongoDB, Elasticsearch, Cassandra, Clickhouse, CouchDB, etc.), message brokers (RabbitMQ, Kafka, Pulsar, Nats, Zookeeper), proxies/load balancers/service meshes (Nginx, Apache, HaProxy, Traefik, Caddy, Linkerd, Istio), runtimes (PHP-FPM, JVM, Sidekiq), data engineering (Apache Flink, Apache Spark, Hadoop), orchestrators (Kubernetes, Nomad, Consul, Etcd, OpenStack), CI/CD (Jenkins, ArgoCD, FluxCD, GitLab CI, Spinnaker), network and security (SSL/TLS, CoreDNS, Vault, Cloudflare, Cilium, eBPF), storage (Ceph, ZFS, OpenEBS, Minio), cloud providers (AWS, Azure, DigitalOcean), observability (Thanos, Loki, Cortex, OpenTelemetry Collector, Grafana Tempo/Mimir/Alloy, Jaeger), and other (APC UPS, Graph Node).

All rules are stored in a single YAML data file (`_data/rules.yml`) and rendered as a static site built with Astro + TypeScript (located in `site/`). The site provides copy-pasteable Prometheus alert snippets and downloadable rule files per exporter.

The project is community-driven. Most contributions are PRs adding or updating rules in `_data/rules.yml`. Files in `dist/rules/` are auto-generated on merge — never edit them manually.

Users can also share their own rule files with `npx awesome-prometheus-alerts share`. Those uploads land in the maintainer's Supabase Storage bucket for asynchronous review; they never modify `_data/rules.yml` directly.

## Architecture

- **`_data/rules.yml`** — The single source of truth for all alerting rules. This is the main file contributors edit. It is NOT a valid Prometheus config; the site renders each rule into copy-pasteable Prometheus alert format.
- **`site/`** — Astro + TypeScript static site that renders the rules into browsable pages and per-exporter downloads. Its file layout and dev/build/lint commands live in **`site/CLAUDE.md`**.
- **`dist/rules/`** — Pre-built downloadable rule files organized by service/exporter (referenced in the site for `wget` commands).
- **`test/fixtures/`** — One Docker Compose stack per exporter, to scrape real metrics. See "Exporter Fixtures" below.
- **`cli/`** — `awesome-prometheus-alerts` npm package: `npx awesome-prometheus-alerts share <paths...>` uploads a user's own rule files. See **`cli/CLAUDE.md`**.
- **`server/`** — Upload endpoint: Supabase Edge Function validating uploads and storing them in Supabase Storage under `<date>/<hostname>/<time>Z/`. See **`server/CLAUDE.md`**.

## Rules YAML Structure

Services are listed in README.md.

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

Services are grouped in category. If you are not sure about the classification, ask the developer.

Field order for a rule is always `name`, `description`, `query`, `severity`, `for`, `comments` (`for` and
`comments` are optional and simply skipped when absent). This is a strict invariant for every rule in the
file, existing or new.

### Rule ordering within an exporter

Within each exporter's `rules:` list, order rules by category, not by add date or alphabetically. An
operator scanning an exporter's page top-to-bottom should read it the way they'd triage the service
during an incident: "is it up?" before "is it slow?" before "is it running low on something?" before
"is this just an FYI?". The categories, in order:

1. **Availability** — the instance/service/cluster is down or unreachable: liveness checks (see
   "Service-down pattern" below), `absent()` checks, quorum/leader loss, replication broken/disconnected,
   election/failover/split-brain. This is what a human needs to know first: is there anyone home.
2. **Resource saturation (USE: Utilization / Saturation / Errors)** — CPU, memory, disk/filesystem,
   network, file descriptors, connection pools. Group rules by resource (all CPU rules together, then all
   memory rules, then all disk rules, etc.) rather than interleaving resources — this keeps a hard
   threshold and its predictive/soft-threshold sibling adjacent (e.g. "disk almost full" next to "disk
   predicted to fill within 24h"), instead of separated by an unrelated resource's alerts.
3. **Performance and errors (RED: Rate / Errors / Duration)** — latency, error rate, timeouts, queue/lag
   backlog, failed jobs, retries, GC pauses, crash-loop/restart-count alerts. The service is up and
   resources look fine, but symptoms indicate degraded behavior.
4. **Capacity and trend** — non-resource capacity concerns that don't fit under a specific USE resource:
   backups/snapshots missing or outdated, quota/license approaching limits, long-term growth trends.
5. **Info, security, and config** — config reload failures, certificate/TLS expiry, auth failures,
   security notifications, config-change detections. Usually `severity: info` (see "Severity levels"
   below), read last because they're awareness-only, not triage priorities.

Within the same category, order by severity (`critical`, then `warning`, then `info`); ties within the
same category and severity keep their existing relative order rather than being reshuffled arbitrarily.

Mark each category boundary with a plain `#` comment (see "Comments" below — this is the source-only
scope, stripped at render time, not the rule-level `comments:` field) directly above the first rule of
that category, with no blank line before it:

```yaml
              #
              # {Category name}
              #
              - name: "<first rule of this category>"
```

Use the category name as written above (`Availability`, `Resource saturation (USE)`, `Performance and
errors (RED)`, `Capacity and trend`, `Info, security, and config`). Omit the header for a category that
has no rules in a given exporter.

A plain `#` note about the first rule of a category goes between the header and that rule, never above the
header: above it, the note reads as belonging to the previous category.

## YAML Authoring Conventions

These are patterns observed consistently across the ~940 existing rules in `_data/rules.yml` but not
enforced by any schema. Follow them for new/edited entries so the file stays uniform.

### Naming fields

- `logo`: `/images/services/<service-slug>.svg`, where `<service-slug>` is the service `name` lowercased
  with every run of non-alphanumeric characters collapsed to a single `-` (e.g. "S.M.A.R.T Device
  Monitoring" → `s-m-a-r-t-device-monitoring.svg`).
- Exporter `name`: the GitHub `org/repo` for third-party exporters (e.g. `oliver006/redis_exporter`), a
  human label for native/embedded exporters (e.g. `Embedded exporter`, `Embedded exporter (Patroni >=
  2.1.0)`), or omitted entirely when only a `slug` is needed.
- `slug`: kebab-case, unique per exporter, vendor/org-prefixed for third-party exporters (e.g.
  `percona-mongodb-exporter`, `spreaker-pgbouncer-exporter`). Native exporters use `embedded-exporter`;
  when a service ships several native exporter variants, disambiguate with a suffix (e.g.
  `embedded-exporter-v2`, `embedded-exporter-legacy`).

### Alert naming

- Human-readable and service-prefixed, e.g. `Redis too many connections`, `Host out of memory` — not the
  PascalCase alertnames used by upstream mixins (the site renders the PascalCase form separately).
- Use `<Service> down` for the canonical liveness check (see "Service-down pattern" below).
- Echo the threshold in parentheses when it helps scanning, e.g. `MySQL too many connections (> 80%)`.

### Descriptions and value formatting

- Keep it a short factual sentence; put the threshold in parentheses when useful.
- Identify the instance as `on {{ $labels.instance }}` or `(instance {{ $labels.instance }})`.
- Format `{{ $value }}` with the formatter matching its unit: `printf "%.2f"` / `printf "%.0f"` for plain
  decimals, `humanize` / `humanize1024` for byte counts (append `B`, e.g. `{{ $value | humanize1024 }}B`), `humanizeDuration`
  for seconds, `humanizePercentage` for 0–1 ratios. See "Descriptions" below for the humanizeDuration
  seconds-vs-milliseconds pitfall.

### Service-down pattern

Choose the liveness check from what is still emitted while the service is down, and take the first step that
applies. A value beats a missing-data heuristic: it names the instance and resolves exactly when the service
recovers.

1. A metric still reports a value: alert on it per instance. See the first three cases below.
2. Every service metric vanishes: alert on the disappearance per deployment with `present_over_time()`. See
   "No metric left to read" below.
3. The exporter target itself is gone: fall back to `absent(up{job="<job>"} == 1)`.

Use `severity: critical` for every service-down rule, replicated services included. A copied rule cannot know
the user's redundancy, so the user downgrades it where a lost instance is tolerable. Use `warning` only when the
crashed component serves no user traffic and its loss breaks nothing by itself.

#### Standalone exporter exposing a reachability metric

The exporter runs as its own process (sidecar or standalone) and reports whether it reached the service.
Most expose a `<prefix>_up` gauge: `mysql_up`, `pg_up`, `redis_up`, `mongodb_up`, `pgbouncer_up`, `phpfpm_up`.

- Write a pair of rules, with this exact shape: a down rule for a steady outage and a flapping rule for a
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

- Never ship the down rule without its flapping rule: a crash-looping service alternates `0` and `1`, every `1`
  resets the `for:` timer, and the down rule alone never fires.
- Never merge both into one `avg_over_time()` rule: the averaged history that reveals a crash-loop also delays
  resolution by minutes and fires on the first failed scrape of a target that just appeared.

- Never add a `job` selector: the metric name already identifies the service, and job names differ between
  environments.
- Never substitute `up{job=...} == 0` or `absent(up{job=...})`: both watch the exporter process, not the
  service.
- Without `<prefix>_up`, search the exporter source for another metric reporting a failed connection or health
  check, and use it in the same shape:
  - Opt-in metric: the NATS exporter `-healthz` flag enables `gnatsd_healthz_status_value`. State the flag in
    `comments:`.
  - Per-collector metric: pin the label, e.g. `elasticsearch_scrape_success{collector="cluster-health"} == 0`.
  - Inverted polarity: alert on the failure value, e.g. `jmx_scrape_error == 1`. `changes()` needs no inversion.
  - Label that flips with the state: each raw series stays constant, so `changes()` sees nothing. Aggregate the
    label away in a subquery, e.g. `changes((max without (value) (gnatsd_healthz_status_value))[10m:]) >= 4`.
- Confirm in source that the metric keeps being emitted while the service is down. A metric that vanishes
  instead can never match `== 0`.

Why it works: the exporter keeps answering scrapes while the service is down, so the gauge drops to `0` for
that one instance instead of vanishing. The target-level `up` series cannot make this distinction (see
"Query design" below). `changes()` counts down/up transitions, so a crash-loop crosses the threshold while a
single outage, or a new target failing its first scrapes, does not.

#### Embedded exporter of a clustered service

The service process serves `/metrics` itself (e.g. etcd, Consul servers, Ceph, Nomad, Patroni), so a dead
member exposes nothing and only `up` could see it.

- Detect a lost member from the surviving peers' view of the cluster: leader presence, quorum, member or node
  count. Examples: `etcd_server_has_leader == 0`,
  `count by (job) (ceph_osd_up == 0) / count by (job) (ceph_osd_up) >= 0.1`.
- Compare against a member count the service reports itself (configured peers, raft voters). Fall back to a
  hard-coded count only when none exists, and flag it as a knob in `comments:`.
- Never use `up{job=...} == 0` to detect a lost member.

Why it works: surviving peers keep reporting, so a lost member shows as a metric value, not as vanished series.
The metric name identifies the service, so no `job` selector is needed.

#### Standalone exporter that fails with the service

The exporter answers HTTP 5xx or exits when it cannot reach the service (e.g. `snmp_exporter`,
`vmware_exporter`, `prometheus-pve-exporter`, `apcupsd_exporter`). The target's own `up` then carries the
service state.

- Use `up{job="<job>"} == 0` and its flapping rule `changes(up{job="<job>"}[10m]) >= 4`.
- Pick the matcher of every `job` selector in the file from how the service is deployed:
  - An official Helm chart exists: match the job names it produces, e.g. `job=~".*snmp.*"` for
    `<release>-prometheus-snmp-exporter`. Use an equality matcher only when the chart fixes the name, e.g.
    `job="cert-manager"`. Add the Helm-chart boilerplate from "Reusable boilerplate comments" below.
  - No official chart, but a de facto standard deployment names the job (community chart, upstream manifests,
    Omnibus package): match it the same way, and name that deployment in the comment.
  - Neither: use an equality matcher, never a regex, and add the job-selector boilerplate, so the user renames the
    job.
- Read the job name from the chart templates: a ServiceMonitor uses the Service name, unless its `jobLabel` names a
  label the Service carries. A PodMonitor uses `<namespace>/<podmonitor>`. A `relabelings` entry on `job` wins.
- Confirm in source that a failed collection fails the scrape. An exporter answering HTTP 200 with missing
  series keeps `up` at `1`: use "No metric left to read" instead.

Why it works: a failed scrape sets `up` to `0` while the target stays declared, so the alert names the
instance. A chart fixes the job naming, so a regex built from its templates matches out of the box. Without a
chart, a regex only guesses the job name: it can silently match nothing, or unrelated jobs.

#### No metric left to read

Nothing reports the loss: a whole embedded cluster is down, a non-clustered embedded service is down, or a
standalone exporter drops the service series without exposing a reachability metric.

- Alert when a service metric seen recently is gone from a deployment. This variant groups by `job` only:

  ```promql
  group by (job) (present_over_time(etcd_server_has_leader[1d]))
  unless on (job)
  group by (job) (etcd_server_has_leader)
  ```

- Choose the grouping by what `instance` means for the tool, and use the same labels in both `group by` and in `on`:
  - Stable address naming one deployment (one exporter per cluster or account, several in one job, e.g. multiple
    Cloudflare exporters): group by `(job, instance)`. Grouped by `job` only, the others hide a vanished one.
  - Address that changes on reschedule (Kubernetes pods), or one member of a cluster (etcd): group by `job` only.
    A per-instance presence check fires on normal cloud churn.
  - State in `comments:` which label to change for the other setup: add `instance` when each instance is its own
    deployment, or remove it when instances are rescheduled pods.
- Use the same service metric on both sides, never `up`: a standalone exporter keeps `up == 1` while the
  service series vanish.
- State in `comments:` that the alert resolves itself once the outage outlasts the `[1d]` window.
- When the exporter target itself is gone, add `absent(up{job="<job>"} == 1)` with `for: 5m`. Flag the job
  name as a knob in `comments:`.

Why it works: `present_over_time()` remembers which deployments emitted the metric, so a vanished deployment
appears in the difference without hard-coding its `job` or `instance`. Prometheus sets both labels on every scraped
series, so the join works with either grouping.

### Version differences

- Most rules of the block break: create a new exporter block with its own `slug` and the version in its `name`,
  e.g. `Embedded exporter (HAProxy >= v2)`, `Embedded exporter (legacy, <v2)` (Jaeger).
- State the cut-off release date in the exporter-level `comments:` of split blocks only, never a later minor's date:
  `Traefik 2.0.0, the cut-off between the v1 and v2 rules, was released on 2019-09-16.`
- Few rules break (series name, label name or label value): keep one block, then pick one per rule:
  - Label value: match both with a regex, e.g. `{state=~"<old>|<new>"}`.
  - Series or label name: join both with `or`, e.g. `rate(<old>[5m]) > N or rate(<new>[5m]) > N`.
  - Query too long or `or` unsuitable: duplicate the rule and suffix the name with the version, e.g. `(v1)`.
- State in the rule-level `comments:` which version uses which name or value, and the cut-off release date
  (YYYY-MM-DD), on each regex, `or` or duplicated rule.
- Put the full expression and its comparison inside each `or` operand, ratios included. Otherwise the old series
  can mask the new one (see "Query design" below).
- Never write `absent(<old>) or absent(<new>)`: it always fires when only one name exists. Use `absent(<old> or <new>)`.

### Reusable boilerplate comments

Reuse these verbatim where they apply, instead of rewording:

- Restart tolerance: `1m delay allows a restart without triggering an alert.`
- Flapping rule: the two `comments:` lines of the flapping rule in "Service-down pattern" above.
- Job selector: `Replace job="<job>" with the actual job name in your Prometheus configuration.`
- Workload selector (any hard-coded `deployment=`, `namespace=`, `container=`... value): name each label to change,
  e.g. `Replace deployment="istio-ingressgateway" and namespace="istio-system" with the names of your ingress gateway deployment.`
- Selector value set by an official Helm chart or a de facto standard deployment (`job`, or a workload label): keep
  its value and name its source, e.g.
  `job=~".*snmp.*" matches the official prometheus-snmp-exporter Helm chart. Adjust it if you deploy otherwise.`
- Arbitrary/workload-dependent threshold: `Threshold of X is arbitrary. Adjust ... to your workload.` (or
  `... is a rough default. Adjust based on your workload.`) — see "Thresholds" below for when to add this.

## Contributing Rules

All rule changes go in `_data/rules.yml`, following the field order and patterns in "Rules YAML Structure" and "YAML Authoring Conventions" above, validated per "Query Validation" and cross-checked against "Common Review Pitfalls" below. Never modify files in `dist/` — they are auto-generated on merge.

Every new exporter block ships with its Docker Compose stack in the same PR, except for a SaaS platform. See "Exporter Fixtures" below.

When a rule change adds a `test/<service>.test.yml` fixture, document its producer contract in `test/README.md`:

- Insert the entry at the position of its exporter in `_data/rules.yml` (category, then service, then exporter order). Example: `mysqld_exporter` (MySQL) goes between `dcgm-exporter` (NVIDIA GPU, an earlier category) and `CloudNativePG` (same category, listed after MySQL).
- Never append to the end of the list: concurrent PRs then edit the same lines and conflict on every rebase.

## Exporter Fixtures

`test/fixtures/<service>/<exporter>/docker-compose.yml` runs the real service with its real exporter. Scrape it to
prove that the metric and label names of a query exist: the synthetic samples of `test/*.test.yml` cannot.

### When to add one

- Add a stack for every new exporter, in the PR that adds its block to `_data/rules.yml`.
- Skip a SaaS platform that exposes the metrics itself: it is too hard to emulate. State in the PR how the metric names were checked instead.
- Skip exporters that only run inside Kubernetes (e.g. Karpenter, Cilium, Istio): they have no fixture yet.

### Layout

- Name `<service>` with the logo slug rule (see "Naming fields"), e.g. `host-and-hardware`. Use the exporter `slug` unchanged for `<exporter>`.
- Keep each folder self-contained: repeat YAML between sibling exporters, never share a base file. Put config files next to `docker-compose.yml`.
- Set the top-level `name:` to `<service>-<exporter>`. Without it, every `embedded-exporter` folder shares one Compose project.

### Ports

- Publish only the ports that serve metrics, as `"127.0.0.1:<host>:<container>"`. For an embedded exporter, publish the service port that serves metrics.
- Give each exporter its own block of 10 host ports, from 20000 up. Publish one port per member when each cluster member serves metrics.
- Never reuse a host port in another folder. The first blocks follow the exporter order of `_data/rules.yml`; gaps belong to exporters without a fixture.
- Take the block after the highest one in use for a new exporter. Never renumber existing blocks.

### Services

- Pin every image to a released version, the latest that the exporter block covers. Use the last v1 release for a v1 block.
- Prefer official, non-alpine images. Add a small `Dockerfile` only when no public image exists. Set `platform: linux/amd64` when no arm64 image exists.
- Build a cluster only when a rule reads a metric that a single node never emits (replication, quorum, partitions), at the smallest size that emits it.
- Add a one-shot seed container when a metric appears only after activity, e.g. a queued message or a proxied request.
- Order startup with `depends_on` and `restart: on-failure`. Add no healthcheck, custom network or data volume.
- Add `privileged`, capabilities or host mounts only when the exporter needs them, with a comment saying why.
- Write credentials inline and obviously fake. Never commit a real one.

### Hardware, licensed and cloud services

- Use a simulator when one exists, e.g. `vcsim` for VMware.
- Without a simulator, write a small fake of the upstream API or device, modelled on its documented responses, and let the real exporter read it.
- When a fake would not stay small, run the real exporter with placeholder credentials, and name what is missing in a comment.
- Never serve a handwritten metrics file: it proves nothing about the exporter.

### Verification

1. Run `docker compose config -q`.
2. Start the stack and scrape every published port.
3. Compare the scrape with the metric names, label names and label values of the queries, and with each `$labels.x` of the descriptions.
4. Explain each missing metric: wrong name, needs an event, or needs hardware or an account. Read the exporter source before calling a name wrong.
   Source confirmation is enough for error metrics: do not inject failures. Report names of older versions as not checked.
5. Stop the stack with `docker compose down -v`.

## Query Validation

- When adding or updating an alert, verify that the PromQL query references metric series that actually exist in the related exporter. Check the exporter's documentation or source code to confirm series names.
- If a newer exporter version deprecates or removes a metric series, support both the old and new names per "Version differences" above. Keep the old name for users on older releases, and state the version and its cut-off release date (YYYY-MM-DD) in `comments:`. Known examples: `kube_hpa_*` renamed to `kube_horizontalpodautoscaler_*` in kube-state-metrics 2.x; node-exporter CLI flags get renamed across versions.
- When writing or reviewing a query, search the internet (exporter docs, GitHub issues, changelogs) to validate correctness and catch outdated series names. When you are not sure about a metric name, always search the internet to confirm it exists and is spelled correctly before using it.
- Pay special attention to metric naming conventions: many exporters add `_total` suffixes for counters and `_seconds_total` for time-based counters. Verify the exact name from source code, not just docs. Known examples: Spark's PrometheusResource adds `_total` and `_seconds_total` suffixes (e.g., `metrics_executor_failedTasks_total`, not `metrics_executor_failedTasks`); Oracle's `oracledb_sessions_value` not `oracledb_sessions_activity`.
- Verify that every label used in selectors, `by()`, `on()`, `group_left` and `{{ $labels.xxx }}` template variables actually exists on the very metric it is read from. Check the exporter docs or source code for the exact label names. Only exceptions: `job` and `instance`, which Prometheus always sets. Known examples: cloudflare/ebpf_exporter uses `id` not `name` for programs, and `config` not `name` for decoder errors.
- When a metric uses info-style patterns (value always 1, information carried in labels), `== 0` will never be true — the metric simply won't exist. Use `absent()` instead. Known examples: `ebpf_exporter_enabled_configs`, `istio_build`. This also defeats range functions: `avg_over_time(istio_build[1m]) < 1` can never fire, because every sample in the window is `1` until the series vanishes and the expression returns no data at all.
- A single metric name can mix counters and gauges, discriminated by a label — the exporter's declared type is then meaningless and correctness rests entirely on the label selector. Known example: `couchdb_replicator_jobs` / `couchdb_replicator_connections` (gesellix exporter declares both `GaugeVec`, but CouchDB's `stats_descriptions.cfg` types them per `metric` label): `crashes`, `starts`, `stops`, `adds`, `removes`, `owner_crashes`, `worker_crashes` are counters (use `rate()`/`increase()`), while `running`, `pending`, `total`, `crashed` are gauges (compare directly). `increase(couchdb_replicator_jobs{metric="running"}[5m])` would be silently wrong and neither the exporter nor promtool would catch it.
- Some metrics are version-dependent. When a metric was renamed or removed in a newer version, add a comment noting the version requirement. Known examples: `go_memstats_gc_cpu_fraction` removed in client_golang v1.12+; `traefik_config_reloads_failure_total` removed in Traefik v3 with no replacement.
- Verify the unit of a metric before setting thresholds. Some metrics use milliseconds while descriptions assume seconds. Known example: Keycloak's `keycloak_request_duration` is in milliseconds, so `> 2` means 2ms not 2s. node_exporter hwmon exports `node_hwmon_temp_alarm` raw (0 or 1) but scales `node_hwmon_temp_crit_alarm_celsius` by 0.001, so test `> 0`, never `== 1`.
- Some exporters expose labels that differ between services even within the same ecosystem. Known example: OpenStack Neutron uses `adminState="up"` while Nova and Cinder use `adminState="enabled"`.
- When an official mixin exists for a service, compare thresholds and time windows against it. Known deviations to watch for: Mimir store-gateway sync uses 1800s (not 600s), Mimir compactor skipped blocks uses `[24h]` (not `[5m]`), Tempo normalizes outstanding blocks per worker.

## Common Review Pitfalls (learned from PR history)

These are the most frequent issues raised during code review on this repo:

### Severity levels
- `critical` = requires immediate human attention. Do not use for informational/security notifications.
- `warning` = needs attention soon but not urgent.
- `info` = awareness only (e.g., config changes, underutilized resources).
- Authentication failures, security notifications, and config-change detections are typically `info`, not `critical`.

### `for` duration
- Omit `for` when the default (0m) is intentional and appropriate — do not add `for: 0m` explicitly.
- Add a `for` duration (e.g., `for: 2m` or `for: 5m`) to tolerate brief unavailability from restarts or transient spikes. Most "service down" rules should have at least `for: 1m`–`2m`.
- Do not blanket-change all `for: 0m` to `for: 1m` — it depends on the alert's semantics and the range window used in `increase()`/`rate()`.

### Query design
- Prefer symptom-based alerts over cause-based alerts to reduce alert fatigue. Example: "service is unreachable" is better than "specific internal counter changed". Metrics like heap object count, allocation rate, or free heap slots are causes, not symptoms — prefer GC duration, latency, or error rate alerts instead.
- Don't add unnecessary aggregation (`avg()`, `avg_over_time()`) on metrics that are local to a single node/instance. Only aggregate when the alert is cluster-wide.
- Report each deployment on its own. The same exporter often runs in several jobs or instances, and an aggregation that drops their labels lets a healthy one hide a broken one (`max`, `sum`), or makes healthy ones fire together (`count(redis_instance_info{role="master"}) > 1`).
  - Map the layers first: one Prometheus server scrapes several jobs, a job several instances, and an instance may report several nodes (e.g. postgres_exporter watching several PostgreSQL nodes).
  - Count service discovery as one more layer of abstraction and aggregation: it chooses which targets share a `job`, and relabeling can rewrite `job` and `instance`.
  - Name the observed object (cluster, pool, node), then group by the labels that identify it: `job`, `instance`, node label. Adapt to each exporter and each question.
  - Give every aggregation a `by()`, and start it with `job`.
  - Order labels in `by`, `without`, `on`, `ignoring`, `group_left` and `group_right`: `job`, `instance`, cluster labels (any name containing `cluster`), `namespace`, then the rest in the author's order.
  - Never add or remove a label to satisfy this order: it only sorts the labels already there.
  - Never group or join by any label (e.g. `namespace`, `pod`) unless the exporter sets it on that very metric, even for Kubernetes-only tools. Check its docs or source. Only exceptions: `job` and `instance`, which Prometheus always sets.
  - Keep the identity labels the exporter sets itself: `cluster` on Vault, `cluster` on Elasticsearch and Pulsar, `server_id` on NATS, `server` on postgres_exporter custom queries. Find them in the exporter docs or source: no need to start the exporter.
  - When only an info metric carries the identity label, join it: `x * on (job, instance) group_left (rabbitmq_cluster) max by (job, instance, rabbitmq_cluster) (rabbitmq_identity_info)`.
  - Embedded exporter: expect one node per instance most of the time, so `(job, instance)` identifies the node.
  - Standalone exporter: check whether one instance reports several nodes. If so, `instance` names the exporter: add the node label the exporter sets, e.g. `server`.
  - Add `instance` when each instance stands alone: databases, and exporters that each watch one whole cluster (Kafka, Solr). Omit it when the value only makes sense across members (quorum, leader count, replicas of one service).
  - Sum the replicas of a proxy (HAProxy, Nginx, Traefik): group by `job` and the pool name (`backend`, `proxy`, `service`, `host`), never `instance`, except if you want to measure a single proxy metric.
  - Drop `job` when the compared series come from several jobs of one deployment (`kubernetes_build_info`, `gitlab_build_info`, Tempo blocklist).
  - Put the same labels in every `on()`. Otherwise two replica sets both named `rs0` abort the rule with `many-to-many matching not allowed`.
  - Never use `count(...) or vector(0)` to detect a missing member: `vector(0)` carries no labels, so it cannot name the deployment. Use `group by (<labels>) (x) unless group by (<labels>) (x{role="master"})`.
  - Skip these labels only when the grouping label is already globally unique, e.g. a Cloudflare `zone`.
  - Test with two deployments sharing the same names, one healthy and one broken: exactly one alert must fire.
- Before writing `max by (...)` / `min by (...)`, check whether the metric's own labels already identify a single instance. If they do, the aggregation collapses nothing and only drops `instance` — the label naming the pod to fix. Known example: `tempo_ingest_group_partition_lag_seconds` carries only `group` and `partition`, and Tempo derives `group` from the StatefulSet prefix and `partition` from the pod ordinal, so `(group, partition)` is already one pod. Aggregate only to cross instances on purpose (e.g. `min by (job, partition)` across zones to mean "every owner is lagging").
- Never combine `avg_over_time()` (or any `*_over_time()` smoothing) with a `for:` — that declares the same window twice. Pick one, based on how the metric behaves:
  - The metric swings and dips back under the threshold within the interval → use `avg_over_time()`. A `for:` requires a *continuous* breach, so every dip resets its timer and the alert never fires.
  - The metric is not expected to vary much → use `for:`. It is cheaper and keeps the raw current value, which `avg_over_time()` obscures.
- Use `*_over_time()` sparingly: it loads every sample in the range window, so it is far more costly than a `for:` on a raw gauge. Reach for it only when the volatility above actually demands it.
- For projection alerts ("resource X exhausted in N days", typically `predict_linear()`), fit the trend over a multi-day range window (e.g. `[3d]`/`[7d]`), not hours — a short window lets a transient spike or a daily cycle dominate the slope and produce wild over/under-estimates. And set the lead time generously: project at least 4 days ahead of the critical point (e.g. `predict_linear(node_filesystem_avail_bytes[3d], 4 * 24 * 3600) < 0`), so a breach forecast landing on a weekend or public holiday still surfaces while the team is around to act.
- Remove unnecessary label filters (e.g., `job="cassandra"` or `cluster=~".*"`) that add noise without value.
- Verify comparison operators match the intent — e.g., "high snapshot count" must use `> N`, not `< N`.
- Never test emptiness with `count by (job) (...) == 0` or `count by (job) (x{state="ok"}) < 1`: `count()` over an empty set returns no series, not `0`, so the rule never fires. Aggregate a gauge that keeps a series per member instead, e.g. `max by (job, service) (traefik_service_server_up) == 0`.
- When dividing counters (e.g., error rate = errors / total), guard against division by zero with `and total > 0` or filter appropriately. This is the most common issue in new PRs — check every ratio query.
- Filter out system/template databases explicitly in DB queries (e.g., PostgreSQL: add `datid!="0"` alongside `datname!~"template.*|postgres"`).
- Never use `rate()` on a gauge metric — use `deriv()` instead. `rate()` is for monotonically increasing counters only.
- A `_total` suffix does not make a metric a counter. Several exporters expose gauges under a `_total` name; wrapping those in `rate()`/`increase()` is the bug, and direct comparison is correct. The decisive check in the source is `Inc()` paired with `Dec()` (or a `.Set()`), and a `GaugeValue`/`NewGaugeVec` declaration. Known examples: `argocd_repo_pending_request_total` (`NewGaugeVec`, `Inc()`/`Dec()` — count of currently-pending requests, drains when locks release), `phpfpm_processes_total{state=...}` (`prometheus.GaugeValue`).
- Conversely, never use `deriv()` or `delta()` on a metric that is a cumulative counter, even if the exporter declares it as `untyped`. The only reliable way to determine whether a metric is a counter or a gauge is to check whether it monotonically increases and resets on restart — not just the declared type. Known examples of untyped metrics with counter semantics: `node_vmstat_*` (e.g., `node_vmstat_pgmajfault`, `node_vmstat_oom_kill`) from node_exporter (cumulative values from /proc/vmstat — the official node_exporter mixin uses `rate()`); MySQL `SHOW GLOBAL STATUS` variables via mysqld_exporter (e.g., `mysql_global_status_slow_queries`, `mysql_global_status_innodb_log_waits`, `mysql_global_status_questions` — all monotonically increasing, use `rate()`/`increase()`); `systemd_socket_refused_connections_total`, declared outright `GaugeValue` while its sibling `systemd_socket_accepted_connections_total` — same D-Bus `uint32`, read on the adjacent line — is declared `CounterValue`.
- PromQL never reads the declared `# TYPE` at query time: `rate()`, `increase()`, `delta()` and `deriv()` only ever see float sample values. "The exporter declares it a gauge, therefore `delta()`" is a non-sequitur — the declaration cannot make `deriv()` correct. Decide from behaviour (monotonic + resets on restart), then pick the function. This matters because the wrong choice fails *silently*: `deriv()` approximates the slope of a counter perfectly well in steady state, and only goes negative across the reset — i.e. the alert breaks at the exact moment it should fire (reboot, service restart).
- When using `increase()` for ratio calculations, prefer `rate()` instead — `increase()` can produce incorrect results when counters reset mid-window.
- When filtering gRPC error codes, don't use `grpc_code!="OK"` — this includes normal application responses like `NotFound`, `AlreadyExists`, and `Cancelled`. Filter to actual errors: `grpc_code=~"Internal|Unavailable|DeadlineExceeded|ResourceExhausted|Aborted|Unknown"`.
- When computing ratios with `rate()` on a metric that is itself already a normalized rate (e.g., Oracle's `v$waitclassmetric`), applying `rate()` computes the rate-of-change of a rate, which is not meaningful.
- When a multi-label metric is used in a binary operation with a metric that has fewer labels, use `ignoring(extra_label)` to avoid join failures. Known example: `systemd_unit_tasks_current / ignoring(type) systemd_unit_tasks_max`.
- Never write `rate(a) or rate(b)` to mean "a or b is happening". `rate()` drops `__name__`, so both operands end up with identical label sets, and `or` keeps only elements of the right side that have *no* match on the left — i.e. it silently discards `rate(b)` entirely and degenerates into `rate(a)`. This is worse when `a` is always present (Vault increments `vault_audit_log_request_failure` on every request, with `0.0` on success, so the masking branch is always taken). Compare each side against its threshold *before* the `or`: `sum(rate(a[5m])) by (job, instance) > 0 or sum(rate(b[5m])) by (job, instance) > 0`. Note `sum(rate({__name__=~"a|b"}[5m])) by (job, instance)` does not work either — it errors with "vector cannot contain metrics with the same labelset".
- When a query groups by labels (e.g., `by (job, le, worker)`), consider the cardinality impact — hundreds of label values means hundreds of independent alerts.
- Ensure `{{ $value | humanizeDuration }}` is only used on values in seconds. If the metric is in milliseconds, divide by 1000 first or use `{{ $value | humanize }}ms`.
- Avoid using `up{job=~"exporter-name"} == 0` to detect whether a service is down. When targets are managed via service discovery or a job reaches multiple targets, a disappeared target causes the `up` series to become stale and vanish rather than drop to 0, so the alert never fires. Prefer application-level or cluster-level metrics instead (e.g., "number of consul cluster members < 3", "PostgreSQL primary node absent"). Exception: an exporter that fails its scrape whenever the service is unreachable, where `up{job="<job>"} == 0` is the service signal (see "Standalone exporter that fails with the service").
- `absent(up{...} == 1)` is **not** an instance of the rule above — it is the fix for it. `absent()` fires *because* the series vanished, which is the failure mode `== 0` misses. Its actual limitation is different: it is cluster-wide (fires only once every matching target is gone) and cannot name the failing instance. To alert on one specific job/instance disappearing rather than waiting for the whole cluster to go dark, pin its identity into the selector as an equality matcher (e.g. `absent(up{job="x", instance="y"})`) — those are also the only labels `absent()` propagates onto the resulting alert. Because of this, one `absent()` rule covers exactly one job/instance combination, so an environment tracking several jobs/instances individually needs roughly as many `absent()` rules. Always pair `absent()` with a `for:` (e.g. `for: 5m`) so it doesn't fire on Prometheus's own startup, before the first scrape has populated the series.

### Thresholds
- Not every threshold deserves a "rough default, adjust to your workload" `comments:` note — only add one when the *right value* depends on something external to server/cluster hardware sizing. Test: "would a bigger or smaller server/cluster change the right value?" If no, skip the comment — this covers ratios/percentages of a resource's own capacity (connection-pool %, heap %, error-rate ratio, node-down %), which are self-normalizing and stay valid at any scale, and occurrence-counts of an event that should never repeat (`> 0` alarms, "job lost", "node offline", structural mismatches), which are bad regardless of scale. Add the comment only when the value tracks traffic composition, business exposure, or an external plan/commitment, and name that variable specifically rather than writing a generic "adjust to your workload." Known no-comment-needed examples: MySQL connections > 80%, Flink JobManager / HBase Region Server heap > 90%/80%, Ceph OSD-down >= 10%, host NIC transmit-error rate > 1%, PHP-FPM max-children-reached 3x/5m — all size-invariant. Known comment-needed examples: Nginx/Traefik 4xx rate > 5% (client-error rate varies by app: bots, rate limits, API misuse), Cloudflare threat count > 3/5m (scales with the app's popularity/exposure, not its server size), JVM objects-pending-finalization > 1000 (depends on the app's own allocation pattern and heap size), SpeedTest download < 100 Mbps (tied to the user's ISP plan, not their hardware).
- HTTP/RPC error-rate ratios split further, even though both read as "ratio tracking traffic composition" at first glance: **5xx** (or generic infra-fault codes/results — gRPC `Internal`/`Unavailable`/`DeadlineExceeded`/`Unknown`, `result="error"`, a KV-store/backend "too many failed X") should be ~0% regardless of infra — these are server-side faults, not client behavior, so skip the comment. **4xx** (client-driven) rates genuinely vary — add a comment naming concrete causes: bots, API misuse, rate limits (429s), short-lived token expiry (401s), malformed clients/scanners. A ratio that mixes both in one query (e.g. `status_code=~"4xx|5xx"`) still needs a comment, but say so explicitly rather than picking one framing. Latency thresholds (ms/s, percentiles) are not self-normalizing either — acceptable latency varies by route and SLA, so add a comment there too, e.g. "acceptable latency varies by route and your SLA — adjust based on your baseline."
- Boolean/complete-failure checks (`== 1` meaning 100% failure, or a ratio that can only ever be 0 or 1) are not graduated thresholds — there is nothing to tune, so skip the comment, same as any other occurrence/state detector. Also skip a ratio that is already a percentage of the metric's own configured limit (e.g. `inflight_requests / max_inflight_requests_limit * 100 > 80`) even if the query happens to contain a traffic-sounding word like "request" — it is self-normalizing like any other capacity ratio (MySQL connections, heap %), not traffic-composition-dependent.
- When the metric is itself defined relative to a config value the operator already controls (e.g. `phpfpm_slow_requests_total` counts requests exceeding the operator-set `request_slowlog_timeout`), do not frame the comment as "adjust this ratio to your workload" — name the actual config knob to tune instead, e.g. "if this fires too often or too rarely, tune request_slowlog_timeout rather than this ratio threshold."
- Prefer relative (proportional) thresholds over absolute ones. These rules are copied into many environments that mix clusters of the same technology at wildly different scales, so an absolute value that fits one deployment is wrong for the next. Express the threshold as a fraction of a capacity, budget, or reference series the query itself carries, so it self-adjusts:
  - Saturation → compare against the resource's own limit/capacity, not a hard-coded amount: `node_network_transmit_bytes_total` rate vs `node_network_speed_bytes` (fire at 80% of link speed, not "> 100MB/s"); connections vs `max_connections` (fire at > 80% of available slots, not "> 500"); used vs total for memory/disk/file-descriptors/pool slots.
  - Flow balance → compare the two sides of a pipeline instead of thresholding one: a queue is backing up when consumption stays below ~75% of production for a sustained window, which generalizes across throughputs where any fixed backlog count would not.
  - Error ratio → threshold the failure fraction, not the raw failure count: alert when more than 5% of requests through a proxy error out (`sum by (job) (rate(errors[5m])) / sum by (job) (rate(total[5m])) > 0.05`, guarding the denominator per the ratio rule in "Query design"), so it holds whether the proxy sees 10 or 10,000 req/s where a fixed "> N errors/s" would fire constantly on a busy node and never on a quiet one.
  - When no capacity series exists, a percentage/ratio is still more portable than a raw count.
  Absolute thresholds are acceptable only when the metric has a workload-independent meaning (latency in seconds, error ratio, TLS days-to-expiry).
- Alternatively, encode a service-level objective directly as the threshold when the service has one: e.g. cap replication lag at 10s, p99 latency at a target, error budget burn rate. An SLO is portable because it expresses the acceptable user-facing outcome, not an infrastructure size.
- When threshold values in a PR seem unreasonable (too high or too low), challenge them with real-world reasoning or exporter docs.
- Watch for thresholds that are so high they only catch catastrophic scenarios and miss real problems. Examples: Go goroutine spike at 100/s (misses gradual leaks), Ruby major GC at 5/s (only fires if app is non-functional), Python gen2 GC at >1/s (extremely rare).
- Watch for thresholds that will fire on normal healthy operation. Examples: Memcached at 90% memory is desired (it's a cache), Flink TaskManager at 90% JVM heap is normal, cache hit rate < 80% is common for cold caches.
- For SNMP bandwidth utilization, `ifSpeed` (Gauge32) maxes at ~4.29 Gbps. For 10G+ interfaces, use `ifHighSpeed * 1000000` instead.
- For alerts using `> 0` on counters with `rate()` or `increase()`, consider whether a single event truly warrants alerting. In most cases, a small threshold (e.g., `> 0.05` for rate, `> 3` for increase) better distinguishes real problems from transient noise.
- When checking a cumulative total metric (one that only resets on process restart) with `> 0`, the alert will fire permanently after the first occurrence and never resolve. Always wrap such metrics in `increase()` or `rate()` to detect new events. Known example: `opensearch_circuitbreaker_tripped_count > 0` fires forever after the first circuit breaker trip.

### Comments

Three distinct scopes exist — don't confuse them:
- Plain YAML `#` comments: source-only, for contributors reading/editing the file. Stripped at parse time, never shown on the site. Used for the file-level notice at the top of `_data/rules.yml` and occasional in-file section headers.
- Rule-level `comments:` field: rendered as a `#` comment in the copy-pasteable snippet for that one rule. Use for non-obvious PromQL logic, threshold rationale, or an edge case specific to that rule — not for restating the description.
- Exporter-level `comments:` field: rendered once before all rules under that exporter. Use for notes that apply exporter-wide (version requirements, known quirks, setup prerequisites) instead of repeating the same note on every rule. Don't state the obvious (e.g. "these metrics are specific to exporter X" — the `name`/`doc_url` already say that).

The split between the two `comments:` fields and a plain `#` comment is by audience, not by importance. Ask who needs the note:
- The operator copying the snippet, to run or tune the alert (threshold rationale, version requirement, a caveat that changes how they read the alert) → rule-level `comments:` field.
- The AI agent adapting a rule into another project's alerting config — same audience as the operator, but more likely to act on the note unattended. Flag values a downstream project will likely need to customize: `job=`/`instance=` label selectors, hard-coded workload names (`deployment=`, `namespace=`, `container=`...; a value set by an official Helm chart or a de facto standard deployment stays, and its comment names it), range windows, and thresholds that clear the bar in "Thresholds" below (not every threshold — see there for which ones actually warrant a note) — so the agent knows exactly which knobs to turn → rule-level `comments:` field.
- The next contributor or reviewer editing the file, so they don't "fix" a rule that is already correct → plain `#` comment. Anything that would be noise inside a copy-pasted Prometheus config belongs here. Typical case: recording that a metric is a gauge despite a `_total` suffix, so nobody wraps it in `rate()` later (see the `argocd_repo_pending_request_total` and `phpfpm_processes_total` rules).

Explain a non-obvious query shape in the rule-level `comments:` field: an operator or agent copying the rule would
otherwise "simplify" it and bring the bug back. Recurring cases:
- `max` instead of `count`: `count()` counts series, not values, and returns no series for an empty group. So
  `count by (job, service) (x) == 0` is never true, and `count by (job) (x{state="active"}) < 1` vanishes once no
  member is active.
- `max by (job, service) (x) == 0` keeps one result per group while any member reports, and reads `0` once every member
  is down. Known fixes: `traefik_service_server_up`, `solr_collections_replica_state`.
- A subquery around a label that flips with the state: see the `changes()` bullets in "Service-down pattern".

Place a plain `#` comment directly above the rule it concerns, never above a category header that would separate them.

A rule or exporter block may have only **one** `comments:` key. YAML silently discards the first when there are duplicate keys in the same mapping — merge multiple paragraphs into a single `comments:` field using the multiline `|` block scalar.

### Descriptions
- Keep descriptions short, factual, and actionable.
- Include what is happening ("Disk is almost full") and why it matters or what to check.
- Use `{{ $labels.instance }}`, `{{ $value }}`, and other template variables in descriptions when useful.
- If the description says "average" but the query uses `histogram_quantile(0.95, ...)`, fix the description to say "p95" (or vice versa).
- When alerting on rates or ratios that may not be intuitive, include `{{ $value }}` in the description so operators can see the actual number.

### Structure
- Some services have multiple exporters (e.g., MongoDB has `percona/mongodb_exporter` and `dcu/mongodb_exporter`). Place rules under the correct exporter.
- Search for duplicates before adding a new rule — a similar alert may already exist under a different exporter or with different thresholds.
- The `slug` field must be unique per exporter and is used for download URLs.

## Reference Sources for Cross-Checking Alerts

Use these sources to criticize and validate PromQL queries, compare thresholds, and find inspiration for new rules.

Everytime you consume an external resource to change a PromQL query, please compare before/after and explain why you think the external source is right.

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
