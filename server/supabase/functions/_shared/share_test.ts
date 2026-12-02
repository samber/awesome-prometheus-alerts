import { assert, assertEquals, assertRejects } from "@std/assert";

import { InvalidRequestError, type Manifest, NoValidFilesError, type ObjectStore, share } from "./share.ts";

const validRules = "groups:\n  - name: example\n    rules:\n      - alert: ExampleDown\n        expr: up == 0\n";

class MemoryStore implements ObjectStore {
  readonly calls: { key: string; body: string; contentType: string }[] = [];
  constructor(private readonly failure?: Error) {}

  put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    this.calls.push({ key, body: new TextDecoder().decode(body), contentType });
    return Promise.resolve();
  }
}

const limits = { maxFiles: 3, maxFileBytes: 1024 };
// 2026-11-08 23:30:12.457 in CET is 22:30:12.457 UTC.
const now = new Date("2026-11-08T23:30:12.457+01:00");

Deno.test("stores files under date, hostname and time, manifest last", async () => {
  const store = new MemoryStore();

  const manifest = await share(
    {
      hostname: "Prod-Prometheus-01.example.com",
      client: { name: "awesome-prometheus-alerts", version: "1.0.0" },
      files: [
        { path: "rules/node.yml", content: validRules },
        { path: "prometheus.yml", content: "global: {}\n" },
      ],
    },
    store,
    limits,
    now,
  );

  const prefix = "2026-11-08/prod-prometheus-01.example.com/223012.457Z";
  assertEquals(manifest.id, prefix);
  assertEquals(manifest.received_at, "2026-11-08T22:30:12.457Z");
  assertEquals(manifest.files.length, 1);
  assertEquals(manifest.files[0]?.path, "rules/node.yml");
  assertEquals(manifest.files[0]?.alerting_rules, 1);
  assertEquals(manifest.files[0]?.sha256.length, 64);
  assertEquals(manifest.rejected?.[0]?.path, "prometheus.yml");
  assert(manifest.rejected?.[0]?.reason.includes("no groups key"));

  assertEquals(store.calls.map((call) => call.key), [`${prefix}/rules/node.yml`, `${prefix}/manifest.json`]);
  assertEquals(store.calls[0]?.body, validRules);
  assertEquals(store.calls[0]?.contentType, "application/yaml");
  assertEquals(store.calls[1]?.contentType, "application/json");
  assertEquals(JSON.parse(store.calls[1]?.body ?? "") as Manifest, manifest);
});

Deno.test("writes the manifest after every file", async () => {
  const store = new MemoryStore();

  await share(
    {
      hostname: "h",
      client: { name: "", version: "" },
      files: [{ path: "a.yml", content: validRules }, { path: "b.yml", content: validRules }],
    },
    store,
    limits,
    now,
  );

  assertEquals(store.calls.length, 3);
  assert(store.calls[2]?.key.endsWith("/manifest.json"));
});

Deno.test("stores nothing when every file is rejected", async () => {
  const store = new MemoryStore();

  const error = await assertRejects(
    () =>
      share(
        {
          hostname: "h",
          client: { name: "", version: "" },
          files: [
            { path: "a.yml", content: "global: {}" },
            { path: "notes.txt", content: validRules },
            { path: "big.yml", content: "#".repeat(2048) },
          ],
        },
        store,
        limits,
        now,
      ),
    NoValidFilesError,
  );

  assertEquals(error.manifest.rejected?.map((file) => file.reason).slice(1), [
    "only .yml and .yaml files are accepted",
    "file is larger than 1024 bytes",
  ]);
  assertEquals(store.calls.length, 0);
});

Deno.test("rejects duplicate paths and malformed UTF-16", async () => {
  const manifest = await share(
    {
      hostname: "h",
      client: { name: "", version: "" },
      files: [
        { path: "rules/a.yml", content: validRules },
        { path: "rules//a.yml", content: validRules },
        { path: "b.yml", content: "groups: \ud800" },
      ],
    },
    new MemoryStore(),
    limits,
    now,
  );

  assertEquals(manifest.rejected?.map((file) => file.reason), ["duplicate path", "file is not valid UTF-8"]);
});

Deno.test("validates the request size", async () => {
  const request = { hostname: "h", client: { name: "", version: "" } };
  await assertRejects(() => share({ ...request, files: [] }, new MemoryStore(), limits, now), InvalidRequestError);
  const tooMany = Array.from({ length: 4 }, () => ({ path: "a.yml", content: validRules }));
  await assertRejects(() => share({ ...request, files: tooMany }, new MemoryStore(), limits, now), InvalidRequestError);
});

Deno.test("propagates storage failures", async () => {
  await assertRejects(
    () =>
      share(
        { hostname: "h", client: { name: "", version: "" }, files: [{ path: "a.yml", content: validRules }] },
        new MemoryStore(new Error("boom")),
        limits,
        now,
      ),
    Error,
    "boom",
  );
});

Deno.test("truncates client fields without splitting characters", async () => {
  const manifest = await share(
    { hostname: "h", client: { name: "é".repeat(40), version: "1.0.0" }, files: [{ path: "a.yml", content: validRules }] },
    new MemoryStore(),
    limits,
    now,
  );

  assertEquals(new TextEncoder().encode(manifest.client.name).length, 64);
});

Deno.test("does not blame the file for unexpected validation failures", async () => {
  // A content getter that throws simulates an internal failure while reading the file.
  const file = {
    path: "a.yml",
    get content(): string {
      throw new TypeError("internal failure");
    },
  };

  await assertRejects(
    () => share({ hostname: "h", client: { name: "", version: "" }, files: [file] }, new MemoryStore(), limits, now),
    TypeError,
    "internal failure",
  );
});
