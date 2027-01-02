-- Files shared with `npx awesome-prometheus-alerts share`, kept for review.
--
-- Every file of this folder runs each time the server starts, in lexical order:
-- write them so that running them again changes nothing (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS shares (
    -- <YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z (UTC)
    id         TEXT PRIMARY KEY,
    hostname   TEXT        NOT NULL,
    -- Client version, per-file rule counts, checksums, issues and rejections.
    manifest   JSONB       NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS shares_created_at_idx ON shares (created_at);

CREATE TABLE IF NOT EXISTS share_files (
    share_id   TEXT        NOT NULL REFERENCES shares (id),
    path       TEXT        NOT NULL,
    -- Of the content, to spot files shared by several hosts.
    sha256     TEXT        NOT NULL,
    content    TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    PRIMARY KEY (share_id, path)
);

CREATE INDEX IF NOT EXISTS share_files_sha256_idx ON share_files (sha256);
