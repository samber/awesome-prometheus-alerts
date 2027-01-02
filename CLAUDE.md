# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Curated collection of ~940 Prometheus alerting rules covering 90+ services across 100+ exporters, in categories: basic resource monitoring (Prometheus, host/hardware, SMART, Docker, Blackbox, Windows, VMware, Netdata), databases (MySQL, PostgreSQL, Redis, MongoDB, Elasticsearch, Cassandra, Clickhouse, CouchDB, etc.), message brokers (RabbitMQ, Kafka, Pulsar, Nats, Zookeeper), proxies/load balancers/service meshes (Nginx, Apache, HaProxy, Traefik, Caddy, Linkerd, Istio), runtimes (PHP-FPM, JVM, Sidekiq), data engineering (Apache Flink, Apache Spark, Hadoop), orchestrators (Kubernetes, Nomad, Consul, Etcd, OpenStack), CI/CD (Jenkins, ArgoCD, FluxCD, GitLab CI, Spinnaker), network and security (SSL/TLS, CoreDNS, Vault, Cloudflare, Cilium, eBPF), storage (Ceph, ZFS, OpenEBS, Minio), cloud providers (AWS, Azure, DigitalOcean), observability (Thanos, Loki, Cortex, OpenTelemetry Collector, Grafana Tempo/Mimir/Alloy, Jaeger), and other (APC UPS, Graph Node).

All rules live in single YAML data file (`_data/rules.yml`), rendered as static site built with Astro + TypeScript (in `site/`). Site provides copy-pasteable Prometheus alert snippets and downloadable rule files per exporter.

Project is community-driven. Most contributions are PRs adding or updating rules in `_data/rules.yml`. Files in `dist/rules/` auto-generated on merge — never edit manually.

Users can also share own rule files with `npx awesome-prometheus-alerts share`. Uploads land in maintainer's Supabase Storage bucket for async review; never modify `_data/rules.yml` directly.

## Architecture

- **`_data/rules.yml`** — Single source of truth for all alerting rules. Main file contributors edit. NOT a valid Prometheus config; site renders each rule into copy-pasteable Prometheus alert format.
- **`site/`** — Astro + TypeScript static site rendering rules into browsable pages and per-exporter downloads. File layout and dev/build/lint commands live in **`site/CLAUDE.md`**.
- **`dist/rules/`** — Pre-built downloadable rule files organized by service/exporter (referenced in site for `wget` commands).
- **`test/fixtures/`** — One Docker Compose stack per exporter, to scrape real metrics. See **`test/fixtures/CLAUDE.md`**.
- **`cli/`** — `awesome-prometheus-alerts` npm package: `npx awesome-prometheus-alerts share <paths...>` uploads user's own rule files. See **`cli/CLAUDE.md`**.
- **`research/`** — Research reports, indexed in **`research/CLAUDE.md`**.
- **`server/`** — Upload endpoint: Supabase Edge Function validating uploads and storing them in Supabase Storage under `<date>/<hostname>/<time>Z/`. See **`server/CLAUDE.md`**.

## Editing Rules

- Read **`_data/CLAUDE.md`** before any change to `_data/rules.yml`: YAML structure, authoring conventions, contributing steps, query validation, review pitfalls, reference sources.
- Read **`test/fixtures/CLAUDE.md`** before adding exporter or fixture stack.
