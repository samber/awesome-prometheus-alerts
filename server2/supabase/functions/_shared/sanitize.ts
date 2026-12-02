// Client-supplied hostnames and paths become Storage object keys. They are
// untrusted: they must never introduce `..`, an absolute path or a `/` in the
// hostname segment. Same rules as server/internal/share/sanitize.go.

const MAX_HOSTNAME_LENGTH = 128;
export const MAX_PATH_LENGTH = 256;
const MAX_PATH_DEPTH = 12;
export const UNKNOWN_HOSTNAME = "unknown-host";

/** Turns a client hostname into a single safe key segment. */
export function sanitizeHostname(raw: string): string {
  let hostname = raw.trim().toLowerCase().replace(/[^a-z0-9.-]+/g, "-");
  hostname = hostname.slice(0, MAX_HOSTNAME_LENGTH);
  hostname = hostname.replace(/^[.-]+|[.-]+$/g, "");
  return hostname === "" ? UNKNOWN_HOSTNAME : hostname;
}

/** Turns a client relative path into a safe key suffix, or throws with the reason. */
export function sanitizePath(raw: string): string {
  const segments = cleanPath(raw.replaceAll("\\", "/"));
  if (segments.length === 0) {
    throw new Error("empty path");
  }
  if (segments.length > MAX_PATH_DEPTH) {
    throw new Error("path is too deep");
  }

  const sanitized = segments
    .map((segment) => segment.replace(/[^A-Za-z0-9._-]+/g, "_"))
    // Segments made only of dots would read as "." or ".." in a key.
    .map((segment) => (segment.replace(/^\.+|\.+$/g, "") === "" ? "_" : segment))
    .join("/");

  if (sanitized.length > MAX_PATH_LENGTH) {
    throw new Error("path is too long");
  }
  if (!/\.ya?ml$/i.test(sanitized)) {
    throw new Error("only .yml and .yaml files are accepted");
  }
  return sanitized;
}

/** Resolves "." and ".." like path.Clean on a path rooted at "/". */
function cleanPath(path: string): string[] {
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments;
}
