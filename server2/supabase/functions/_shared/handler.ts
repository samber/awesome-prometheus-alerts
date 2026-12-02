// HTTP layer of the share function. Same contract as server/internal/api:
// POST JSON {hostname, client, files[]} returns 201 and the manifest, or
// {error, rejected?} with 400, 413, 415, 422, 429 or 500.

import type { Config } from "./config.ts";
import { clientIp, type RateLimiter } from "./rate_limit.ts";
import { InvalidRequestError, NoValidFilesError, type ObjectStore, share, type ShareRequest } from "./share.ts";

export type Dependencies = {
  config: Config;
  store: ObjectStore;
  rateLimiter: RateLimiter;
  now?: () => Date;
  log?: (level: "info" | "error", message: string, fields: Record<string, unknown>) => void;
};

const USAGE = `awesome-prometheus-alerts share server

Share your alerting rules with:

  npx awesome-prometheus-alerts share <files or directories...>
`;

class BodyTooLargeError extends Error {}

export async function handle(request: Request, deps: Dependencies): Promise<Response> {
  const log = deps.log ?? defaultLog;

  if (request.method === "GET") {
    return new URL(request.url).pathname.endsWith("/healthz")
      ? json(200, { status: "ok" })
      : new Response(USAGE, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  if (request.method !== "POST") {
    return json(405, { error: "method not allowed" }, { allow: "GET, POST" });
  }

  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return json(415, { error: "Content-Type must be application/json" });
  }
  // Client IPs are personal data: used for rate limiting only, never logged.
  if (!deps.rateLimiter.allow(clientIp(request))) {
    return json(429, { error: "too many requests" });
  }

  let body: unknown;
  try {
    body = JSON.parse(await readBody(request, deps.config.maxBodyBytes));
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return json(413, { error: "request body is too large" });
    }
    return json(400, { error: "request body is not valid JSON" });
  }

  const parsed = parseShareRequest(body);
  if (!parsed) {
    return json(400, { error: "request body is not valid JSON" });
  }

  try {
    const manifest = await share(parsed, deps.store, deps.config, deps.now?.());
    log("info", "share stored", {
      upload_id: manifest.id,
      files: manifest.files.length,
      rejected: manifest.rejected?.length ?? 0,
      rules: manifest.files.reduce((total, file) => total + file.alerting_rules + file.recording_rules, 0),
      client_version: manifest.client.version,
    });
    return json(201, manifest);
  } catch (error) {
    if (error instanceof NoValidFilesError) {
      log("info", "share rejected", { upload_id: error.manifest.id, rejected: error.manifest.rejected?.length ?? 0 });
      return json(422, { error: "none of the files is a valid Prometheus rule file", rejected: error.manifest.rejected });
    }
    if (error instanceof InvalidRequestError) {
      return json(400, { error: error.message });
    }
    log("error", "share failed", { error: (error as Error).message });
    return json(500, { error: "the upload could not be stored, please retry later" });
  }
}

/** Reads the body as text, aborting as soon as it exceeds maxBytes. */
async function readBody(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    throw new BodyTooLargeError();
  }
  if (!request.body) {
    return "";
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

/** Validates the JSON shape; unknown fields are ignored for forward compatibility. */
function parseShareRequest(body: unknown): ShareRequest | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return undefined;
  }
  const record = body as Record<string, unknown>;
  const client = (typeof record.client === "object" && record.client !== null ? record.client : {}) as Record<string, unknown>;
  const files = record.files ?? [];
  if (!Array.isArray(files)) {
    return undefined;
  }

  const parsedFiles: ShareRequest["files"] = [];
  for (const file of files) {
    if (typeof file !== "object" || file === null) {
      return undefined;
    }
    const { path, content } = file as Record<string, unknown>;
    parsedFiles.push({ path: typeof path === "string" ? path : "", content: typeof content === "string" ? content : "" });
  }
  return {
    hostname: typeof record.hostname === "string" ? record.hostname : "",
    client: {
      name: typeof client.name === "string" ? client.name : "",
      version: typeof client.version === "string" ? client.version : "",
    },
    files: parsedFiles,
  };
}

function json(status: number, value: unknown, headers: Record<string, string> = {}): Response {
  return new Response(`${JSON.stringify(value)}\n`, {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function defaultLog(level: "info" | "error", message: string, fields: Record<string, unknown>): void {
  const line = JSON.stringify({ level, msg: message, ...fields });
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}
