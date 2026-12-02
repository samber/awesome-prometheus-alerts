import { assertEquals, assertThrows } from "@std/assert";

import { sanitizeHostname, sanitizePath, UNKNOWN_HOSTNAME } from "./sanitize.ts";

const hostnames: [string, string][] = [
  ["prometheus-01", "prometheus-01"],
  ["Prod.Example.COM", "prod.example.com"],
  ["  my host  ", "my-host"],
  ["../../etc", "etc"],
  ["a/b\\c", "a-b-c"],
  ["..", UNKNOWN_HOSTNAME],
  ["", UNKNOWN_HOSTNAME],
  ["héllo wörld", "h-llo-w-rld"],
  ["-leading.and.trailing.-", "leading.and.trailing"],
  ["a".repeat(200), "a".repeat(128)],
  ["DESKTOP-ABC123\u0000\nnext", "desktop-abc123-next"],
];

for (const [raw, expected] of hostnames) {
  Deno.test(`sanitizeHostname(${JSON.stringify(raw.slice(0, 30))})`, () => {
    assertEquals(sanitizeHostname(raw), expected);
  });
}

const acceptedPaths: [string, string][] = [
  ["rules/node.yml", "rules/node.yml"],
  ["/etc/prometheus/rules.yaml", "etc/prometheus/rules.yaml"],
  ["../../secret/x.yml", "secret/x.yml"],
  ["rules\\windows\\a.yml", "rules/windows/a.yml"],
  ["my rules/Node (1).YML", "my_rules/Node_1_.YML"],
  ["./a/./b/../c.yml", "a/c.yml"],
  ["...hidden/x.yml", "...hidden/x.yml"],
];

for (const [raw, expected] of acceptedPaths) {
  Deno.test(`sanitizePath accepts ${raw}`, () => {
    assertEquals(sanitizePath(raw), expected);
  });
}

const rejectedPaths: [string, string][] = [
  ["", "empty path"],
  ["/", "empty path"],
  ["../..", "empty path"],
  ["notes.txt", "only .yml and .yaml files are accepted"],
  ["rules/", "only .yml and .yaml files are accepted"],
  [`${"a/".repeat(13)}x.yml`, "path is too deep"],
  [`${"a".repeat(300)}.yml`, "path is too long"],
];

for (const [raw, reason] of rejectedPaths) {
  Deno.test(`sanitizePath rejects: ${reason} (${raw.slice(0, 20)})`, () => {
    assertThrows(() => sanitizePath(raw), Error, reason);
  });
}
