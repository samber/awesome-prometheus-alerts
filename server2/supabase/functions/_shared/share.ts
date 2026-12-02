// Validates shared rule files and stores the accepted ones.
//
// Each upload is written under `<YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z/` (UTC):
// the files keep their relative paths, and manifest.json is written last. A
// folder without manifest.json is an interrupted upload and must be ignored.
// The layout and manifest match server/internal/share, so both servers feed
// the same review tooling.

import { MAX_PATH_LENGTH, sanitizeHostname, sanitizePath } from "./sanitize.ts";
import { NotRuleFileError, type Report, truncateBytes, validate } from "./validator.ts";

export const MANIFEST_NAME = "manifest.json";
export const MANIFEST_SCHEMA_VERSION = 1;

const MAX_CLIENT_FIELD_BYTES = 64;
const UPLOAD_CONCURRENCY = 8;
const YAML_CONTENT_TYPE = "application/yaml";
const JSON_CONTENT_TYPE = "application/json";

/** Persists objects. Implemented by SupabaseStore. */
export interface ObjectStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
}

export type Client = { name: string; version: string };

export type ShareRequest = {
  hostname: string;
  client: Client;
  files: { path: string; content: string }[];
};

export type AcceptedFile = { path: string; size: number; sha256: string } & Report;
export type RejectedFile = { path: string; reason: string };

export type Manifest = {
  schema_version: number;
  id: string;
  received_at: string;
  hostname: string;
  client: Client;
  files: AcceptedFile[];
  rejected?: RejectedFile[];
};

export type Limits = { maxFiles: number; maxFileBytes: number };

export class InvalidRequestError extends Error {
  constructor(reason: string) {
    super(`invalid share request: ${reason}`);
    this.name = "InvalidRequestError";
  }
}

/** A file-level reason not to store a file, reported to the client. */
class RejectedFileError extends Error {}

/** Every file was rejected; the manifest lists the reasons. Nothing was stored. */
export class NoValidFilesError extends Error {
  constructor(readonly manifest: Manifest) {
    super("no valid rule file");
    this.name = "NoValidFilesError";
  }
}

const encoder = new TextEncoder();

export async function share(
  request: ShareRequest,
  store: ObjectStore,
  limits: Limits,
  now: Date = new Date(),
): Promise<Manifest> {
  if (request.files.length === 0) {
    throw new InvalidRequestError("no file");
  }
  if (request.files.length > limits.maxFiles) {
    throw new InvalidRequestError(`too many files (${request.files.length} > ${limits.maxFiles})`);
  }

  const receivedAt = now.toISOString();
  const hostname = sanitizeHostname(request.hostname);
  const manifest: Manifest = {
    schema_version: MANIFEST_SCHEMA_VERSION,
    id: uploadId(receivedAt, hostname),
    received_at: receivedAt,
    hostname,
    client: {
      name: truncateBytes(request.client.name, MAX_CLIENT_FIELD_BYTES),
      version: truncateBytes(request.client.version, MAX_CLIENT_FIELD_BYTES),
    },
    files: [],
  };

  const contents = new Map<string, Uint8Array>();
  const rejected: RejectedFile[] = [];
  for (const file of request.files) {
    try {
      const accepted = await inspect(file, contents, limits);
      contents.set(accepted.file.path, accepted.content);
      manifest.files.push(accepted.file);
    } catch (error) {
      // Anything else is a server fault: it must surface as a 500, not be
      // blamed on the user's file.
      if (!(error instanceof RejectedFileError || error instanceof NotRuleFileError)) {
        throw error;
      }
      rejected.push({ path: truncateBytes(file.path, MAX_PATH_LENGTH), reason: error.message });
    }
  }
  if (rejected.length > 0) {
    manifest.rejected = rejected;
  }
  if (manifest.files.length === 0) {
    throw new NoValidFilesError(manifest);
  }

  await runLimited(
    [...contents].map(([path, content]) => () => store.put(`${manifest.id}/${path}`, content, YAML_CONTENT_TYPE)),
    UPLOAD_CONCURRENCY,
  );
  await store.put(`${manifest.id}/${MANIFEST_NAME}`, encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`), JSON_CONTENT_TYPE);
  return manifest;
}

/** `<YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z`, from an ISO 8601 UTC timestamp. */
function uploadId(receivedAt: string, hostname: string): string {
  const [date, time = ""] = receivedAt.split("T");
  const clock = time.replace("Z", "").replaceAll(":", "");
  return `${date}/${hostname}/${clock}Z`;
}

async function inspect(
  file: { path: string; content: string },
  seen: Map<string, Uint8Array>,
  limits: Limits,
): Promise<{ file: AcceptedFile; content: Uint8Array }> {
  let path: string;
  try {
    path = sanitizePath(file.path);
  } catch (error) {
    throw new RejectedFileError((error as Error).message);
  }
  if (seen.has(path)) {
    throw new RejectedFileError("duplicate path");
  }
  if (!file.content.isWellFormed()) {
    throw new RejectedFileError("file is not valid UTF-8");
  }
  const content = encoder.encode(file.content);
  if (content.length > limits.maxFileBytes) {
    throw new RejectedFileError(`file is larger than ${limits.maxFileBytes} bytes`);
  }

  const report: Report = validate(file.content);

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", content));
  const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { file: { path, size: content.length, sha256, ...report }, content };
}

async function runLimited(tasks: (() => Promise<void>)[], concurrency: number): Promise<void> {
  const queue = [...tasks];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    for (let task = queue.shift(); task; task = queue.shift()) {
      await task();
    }
  });
  await Promise.all(workers);
}
