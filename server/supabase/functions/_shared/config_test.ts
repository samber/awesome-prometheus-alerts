import { assertEquals, assertThrows } from "@std/assert";

import { loadConfig } from "./config.ts";

Deno.test("loadConfig applies defaults", () => {
  assertEquals(loadConfig({}), {
    bucket: "shares",
    prefix: "",
    maxFiles: 500,
    maxFileBytes: 1024 * 1024,
    maxBodyBytes: 16 * 1024 * 1024,
    rateLimitRequests: 10,
    rateLimitWindowMs: 3_600_000,
  });
});

Deno.test("loadConfig reads overrides", () => {
  const config = loadConfig({ SHARE_BUCKET: "uploads", SHARE_PREFIX: "/v1/", RATE_LIMIT_WINDOW_SECONDS: "60" });

  assertEquals(config.bucket, "uploads");
  assertEquals(config.prefix, "v1");
  assertEquals(config.rateLimitWindowMs, 60_000);
});

Deno.test("loadConfig rejects invalid numbers", () => {
  assertThrows(() => loadConfig({ MAX_FILES: "many" }), Error, "MAX_FILES");
  assertThrows(() => loadConfig({ MAX_FILE_BYTES: "0" }), Error, "MAX_FILE_BYTES");
});
