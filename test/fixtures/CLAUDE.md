# CLAUDE.md — Exporter fixtures

Project overview: `../../CLAUDE.md`.

## Exporter Fixtures

`test/fixtures/<service>/<exporter>/docker-compose.yml` runs real service with real exporter. Scrape it to
prove query's metric and label names exist: synthetic samples of `test/*.test.yml` cannot.

### When to add one

- Add stack for every new exporter, in PR adding its block to `_data/rules.yml`.
- Skip SaaS platform exposing metrics itself: too hard to emulate. State in PR how metric names were checked instead.
- Skip exporters running only inside Kubernetes (e.g. Karpenter, Cilium, Istio): no fixture yet.

### Layout

- Name `<service>` with logo slug rule (see "Naming fields" in `../../_data/CLAUDE.md`), e.g. `host-and-hardware`. Use exporter `slug` unchanged for `<exporter>`.
- Keep each folder self-contained: repeat YAML between sibling exporters, never share base file. Put config files next to `docker-compose.yml`.
- Set top-level `name:` to `<service>-<exporter>`. Without it, every `embedded-exporter` folder shares one Compose project.

### Ports

- Publish only ports serving metrics, as `"127.0.0.1:<host>:<container>"`. For embedded exporter, publish service port serving metrics.
- Give each exporter own block of 10 host ports, from 20000 up. Publish one port per member when each cluster member serves metrics.
- Never reuse host port in another folder. First blocks follow exporter order of `_data/rules.yml`; gaps belong to exporters without fixture.
- New exporter takes block after highest in use. Never renumber existing blocks.

### Services

- Use `latest` for every image. Take latest version of every package, plugin and download inside a `Dockerfile`: no version pin.
- Without usable `latest`, use closest floating tag, e.g. `netdata/netdata:stable`, `traefik:v1.7`, `haproxy:1.9`, `solr:9`, `cassandra:4.1`, `mcr.microsoft.com/mssql/server:2025-latest`.
- For rule block covering old major line, use that line's floating tag.
- Pin exact version only when floating tag is missing, lags behind newest release (currently `grafana/tempo`, `grafana/promtail`, `apache/hadoop`), or breaks stack (`ghcr.io/spinnaker/*:2026.4-latest` reports non-SemVer version, so Gate won't start).
- Justify each exact pin in one-line comment above `image:` or `FROM`.
- When release asset name carries the version, resolve latest tag at build time, as in `hadoop/jmx_exporter/Dockerfile`.
- Prefer official, non-alpine images. Add small `Dockerfile` only when no public image exists. Set `platform: linux/amd64` when no arm64 image exists.
- Build cluster only when rule reads metric single node never emits (replication, quorum, partitions), at smallest size emitting it.
- Add one-shot seed container when metric appears only after activity, e.g. queued message or proxied request.
- Order startup with `depends_on` and `restart: on-failure`. Add no healthcheck, custom network or data volume.
- Add `privileged`, capabilities or host mounts only when exporter needs them, with comment saying why.
- Write credentials inline and obviously fake. Never commit real one.

### Hardware, licensed and cloud services

- Use simulator when one exists, e.g. `vcsim` for VMware.
- Without simulator, write small fake of upstream API or device, modelled on documented responses, and let real exporter read it.
- When fake would not stay small, run real exporter with placeholder credentials, and name what's missing in comment.
- Never serve handwritten metrics file: proves nothing about exporter.

### Verification

1. Run `docker compose config -q`.
2. Run `docker compose pull --ignore-buildable` and `docker compose build --pull --no-cache`: cached `latest` may be stale. Then start stack and scrape every published port.
3. Compare scrape with queries' metric names, label names and label values, and with each `$labels.x` of descriptions.
4. Explain each missing metric: wrong name, needs event, or needs hardware or account. Read exporter source before calling name wrong.
   Source confirmation enough for error metrics: don't inject failures. Report names of older versions as not checked.
5. Stop stack with `docker compose down -v`.
