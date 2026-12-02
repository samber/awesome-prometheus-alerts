import { assert, assertEquals, assertThrows } from "@std/assert";

import { NotRuleFileError, truncateBytes, validate } from "./validator.ts";

const prometheusRuleFile = `
groups:
  - name: host
    rules:
      - alert: HostOutOfMemory
        expr: node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes < 0.1
        for: 2m
        annotations:
          description: "Memory is low on {{ $labels.instance }}"
      - record: instance:node_cpu:rate5m
        expr: sum by (instance) (rate(node_cpu_seconds_total{mode!="idle"}[5m]))
`;

const prometheusRuleCRD = `
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: example
spec:
  groups:
    - name: example
      rules:
        - alert: ExampleDown
          expr: up{job="example"} == 0
`;

Deno.test("accepts a Prometheus rule file", () => {
  assertEquals(validate(prometheusRuleFile), {
    documents: 1,
    formats: ["prometheus"],
    groups: 1,
    alerting_rules: 1,
    recording_rules: 1,
  });
});

Deno.test("accepts multi-document files mixing rule files and PrometheusRule resources", () => {
  const report = validate(`---\n${prometheusRuleCRD}\n---\n${prometheusRuleFile}\n---\n`);

  assertEquals(report.documents, 2);
  assertEquals(report.formats, ["prometheus", "prometheus-rule-crd"]);
  assertEquals(report.alerting_rules, 2);
  assertEquals(report.recording_rules, 1);
});

Deno.test("annotates malformed rules without rejecting the file, and ignores the query language", () => {
  const report = validate(`
groups:
  - rules:
      - alert: LokiErrors
        expr: sum(rate({app="api"} |= "error" [5m])) > 10
      - alert: Missing
      - expr: up == 0
      - alert: Both
        record: both
        expr: up
`);

  assertEquals(report.alerting_rules, 2);
  assertEquals(report.issues, [
    { document: 1, message: "group has no name" },
    { document: 1, rule: "Missing", message: "rule has no expr" },
    { document: 1, message: "rule has neither alert nor record" },
    { document: 1, rule: "Both", message: "rule has both alert and record" },
  ]);
});

const rejected: [string, string, string][] = [
  ["prometheus config", "global:\n  scrape_interval: 15s\nscrape_configs:\n  - job_name: x\n", "document 1: no groups key"],
  [
    "secret mixed with a rule CRD",
    `${prometheusRuleCRD}\n---\napiVersion: v1\nkind: Secret\ndata:\n  token: c2VjcmV0\n`,
    'document 2: unsupported kind "Secret"',
  ],
  ["invalid yaml", "groups: [\n", "invalid YAML"],
  ["top-level list", "- a\n- b\n", "top-level value is not a mapping"],
  ["groups not a list", "groups: foo\n", "groups is not a list"],
  ["no rules", "groups:\n  - name: empty\n    rules: []\n", "no alerting or recording rule found"],
  ["empty file", "", "no alerting or recording rule found"],
  ["crd without spec", "kind: PrometheusRule\nmetadata:\n  name: x\n", "PrometheusRule has no spec mapping"],
  ["malformed group", "groups:\n  - just-a-string\n", "malformed groups"],
];

for (const [name, content, reason] of rejected) {
  Deno.test(`rejects ${name}`, () => {
    const error = assertThrows(() => validate(content), NotRuleFileError);
    assert(error.message.includes(reason), error.message);
  });
}

Deno.test("rejects files abusing aliases", () => {
  const lines = ["a: &a [x, x, x, x, x, x, x, x, x, x]"];
  for (let level = 1; level < 8; level++) {
    const ref = String.fromCharCode(96 + level);
    const name = String.fromCharCode(97 + level);
    lines.push(`${name}: &${name} [${Array(10).fill(`*${ref}`).join(", ")}]`);
  }
  lines.push("groups: []");

  assertThrows(() => validate(lines.join("\n")), NotRuleFileError, "invalid YAML");
});

Deno.test("truncateBytes never splits a character", () => {
  const truncated = truncateBytes("é".repeat(10), 5);

  assertEquals(truncated, "éé");
  assertEquals(truncateBytes("short", 10), "short");
});
