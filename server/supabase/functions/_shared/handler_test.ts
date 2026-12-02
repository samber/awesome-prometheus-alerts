import { assert, assertEquals } from "@std/assert";

import type { Config } from "./config.ts";
import { handle } from "./handler.ts";
import { RateLimiter } from "./rate_limit.ts";
import type { ObjectStore } from "./share.ts";

const validRules = "groups:\n  - name: g\n    rules:\n      - alert: A\n        expr: up == 0\n";

const config: Config = {
  bucket: "shares",
  prefix: "",
  maxFiles: 10,
  maxFileBytes: 4096,
  maxBodyBytes: 2048,
  rateLimitRequests: 10,
  rateLimitWindowMs: 60_000,
};

function deps(overrides: { store?: ObjectStore; rateLimit?: number } = {}) {
  const keys: string[] = [];
  const store: ObjectStore = overrides.store ?? {
    put: (key) => {
      keys.push(key);
      return Promise.resolve();
    },
  };
  return {
    keys,
    deps: {
      config,
      store,
      rateLimiter: new RateLimiter(overrides.rateLimit ?? 10, 60_000),
      now: () => new Date("2026-11-08T12:00:00.000Z"),
      log: () => {},
    },
  };
}

function post(body: string, contentType = "application/json", ip = "192.0.2.1"): Request {
  return new Request("http://localhost/shares", {
    method: "POST",
    headers: { "content-type": contentType, "x-forwarded-for": ip },
    body,
  });
}

const validBody = JSON.stringify({
  hostname: "host",
  client: { name: "cli", version: "1.0.0" },
  files: [{ path: "a.yml", content: validRules }],
  future_field: true,
});

Deno.test("returns 201 and the manifest", async () => {
  const { deps: d, keys } = deps();

  const response = await handle(post(validBody), d);

  assertEquals(response.status, 201);
  const manifest = await response.json();
  assertEquals(manifest.id, "2026-11-08/host/120000.000Z");
  assertEquals(keys, ["2026-11-08/host/120000.000Z/a.yml", "2026-11-08/host/120000.000Z/manifest.json"]);
});

const errorCases: [string, () => Request, number, string][] = [
  ["wrong content type", () => post("{}", "text/plain"), 415, "Content-Type must be application/json"],
  ["invalid json", () => post("{"), 400, "request body is not valid JSON"],
  ["json array", () => post("[]"), 400, "request body is not valid JSON"],
  ["body too large", () => post(JSON.stringify({ hostname: "a".repeat(4096) })), 413, "request body is too large"],
  ["no file", () => post("{}"), 400, "invalid share request: no file"],
];

for (const [name, request, status, message] of errorCases) {
  Deno.test(`returns ${status} on ${name}`, async () => {
    const response = await handle(request(), deps().deps);

    assertEquals(response.status, status);
    assertEquals((await response.json()).error, message);
  });
}

Deno.test("returns 422 with the rejection reasons", async () => {
  const body = JSON.stringify({ hostname: "h", files: [{ path: "prometheus.yml", content: "global: {}" }] });

  const response = await handle(post(body), deps().deps);

  assertEquals(response.status, 422);
  const payload = await response.json();
  assertEquals(payload.error, "none of the files is a valid Prometheus rule file");
  assertEquals(payload.rejected[0].path, "prometheus.yml");
});

Deno.test("returns 500 without leaking storage errors", async () => {
  const store: ObjectStore = { put: () => Promise.reject(new Error("bucket secret detail")) };

  const response = await handle(post(validBody), deps({ store }).deps);

  assertEquals(response.status, 500);
  const payload = await response.json();
  assertEquals(payload.error, "the upload could not be stored, please retry later");
  assert(!JSON.stringify(payload).includes("secret"));
});

Deno.test("rate limits per client IP", async () => {
  const { deps: d } = deps({ rateLimit: 2 });

  assertEquals((await handle(post(validBody, "application/json", "198.51.100.7"), d)).status, 201);
  assertEquals((await handle(post(validBody, "application/json", "198.51.100.7"), d)).status, 201);
  assertEquals((await handle(post(validBody, "application/json", "198.51.100.7"), d)).status, 429);
  assertEquals((await handle(post(validBody, "application/json", "203.0.113.9"), d)).status, 201);
});

Deno.test("serves usage text, health check and rejects other methods", async () => {
  const usage = await handle(new Request("http://localhost/shares"), deps().deps);
  assertEquals(usage.status, 200);
  assert((await usage.text()).includes("npx awesome-prometheus-alerts share"));

  const health = await handle(new Request("http://localhost/shares/healthz"), deps().deps);
  assertEquals(await health.json(), { status: "ok" });

  const put = await handle(new Request("http://localhost/shares", { method: "PUT" }), deps().deps);
  assertEquals(put.status, 405);
});
