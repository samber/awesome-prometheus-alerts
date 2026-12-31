import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SERVER_URL, GITHUB_URL, LINKEDIN_URL, TWITTER_URL } from '../src/constants.js';
import { palette } from '../src/output.js';
import { share, type Io, type ShareOptions } from '../src/share.js';
import { shareEndpoint, type UploadPayload } from '../src/upload.js';

const ruleFile = 'groups:\n  - name: g\n    rules:\n      - alert: A\n        expr: up == 0\n';

type Captured = {
  io: Io;
  stdout: string[];
  stderr: string[];
  requests: { url: string; payload: UploadPayload }[];
  questions: string[];
  opened: string[];
};

function captureIo(response: { status: number; body: unknown }, overrides: Partial<Io> = {}): Captured {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const requests: Captured['requests'] = [];
  const questions: string[] = [];
  const opened: string[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), payload: JSON.parse(String(init?.body)) as UploadPayload });
    return new Response(JSON.stringify(response.body), { status: response.status });
  });
  return {
    stdout,
    stderr,
    requests,
    questions,
    opened,
    io: {
      out: (line = '') => stdout.push(line),
      err: (line = '') => stderr.push(line),
      interactive: true,
      confirm: async (question) => {
        questions.push(question);
        return true;
      },
      openUrl: async (url) => {
        opened.push(url);
        return true;
      },
      colors: palette({ isTTY: false }, {}),
      fetch: fetchMock as unknown as typeof fetch,
      ...overrides,
    },
  };
}

describe('share', () => {
  let root: string;
  let options: ShareOptions;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'apa-share-'));
    await mkdir(path.join(root, 'prometheus/rules'), { recursive: true });
    await writeFile(path.join(root, 'prometheus/rules/node.yml'), ruleFile);
    await writeFile(path.join(root, 'prometheus/prometheus.yml'), 'global: {}\nscrape_configs: []\n');
    options = {
      paths: [path.join(root, 'prometheus')],
      serverUrl: 'https://share.example.com',
      hostname: 'prom-01',
      yes: false,
      dryRun: false,
    };
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('uploads rule files only and thanks the user', async () => {
    const captured = captureIo({
      status: 201,
      body: { id: '2026-11-08/prom-01/120000.000Z', hostname: 'prom-01', files: [{ path: 'prometheus/rules/node.yml' }] },
    });

    const code = await share(options, captured.io);

    expect(code).toBe(0);
    expect(captured.requests).toHaveLength(1);
    expect(captured.requests[0]?.url).toBe('https://share.example.com/v1/shares');
    expect(captured.requests[0]?.payload).toEqual({
      hostname: 'prom-01',
      client: { name: 'awesome-prometheus-alerts', version: expect.any(String) },
      files: [{ path: 'prometheus/rules/node.yml', content: ruleFile }],
    });
    const output = captured.stdout.join('\n');
    expect(output).toContain('skipped: Prometheus server configuration (may contain credentials)');
    expect(output).toContain('Shared 1 file (reference: 2026-11-08/prom-01/120000.000Z)');
    expect(output).toContain('Thank you for sharing your alerting rules!');
    expect(output).toContain(TWITTER_URL);
    expect(output).toContain(LINKEDIN_URL);
  });

  it('does not upload during a dry run', async () => {
    const captured = captureIo({ status: 201, body: {} });

    const code = await share({ ...options, dryRun: true }, captured.io);

    expect(code).toBe(0);
    expect(captured.requests).toHaveLength(0);
    expect(captured.stdout.join('\n')).toContain('Dry run: nothing was uploaded.');
  });

  it('shows the upload path when two files have the same name', async () => {
    await writeFile(path.join(root, 'node.yml'), ruleFile);
    const nested = path.join('prometheus', 'rules', 'node.yml');
    const captured = captureIo({ status: 201, body: {} }, { cwd: root });

    const code = await share({ ...options, paths: ['node.yml', nested], dryRun: true }, captured.io);

    expect(code).toBe(0);
    expect(captured.requests).toHaveLength(0);
    const output = captured.stdout.join('\n');
    expect(output).toContain('node.yml (1 rule)');
    expect(output).toContain(`${nested} (1 rule, upload path: node-2.yml)`);
  });

  it('shares when the user just presses Enter', async () => {
    const captured = captureIo(
      { status: 201, body: { id: '2026-11-08/prom-01/120000.000Z', hostname: 'prom-01', files: [{ path: 'prometheus/rules/node.yml' }] } },
      { confirm: async (_question, defaultYes = false) => defaultYes },
    );

    expect(await share(options, captured.io)).toBe(0);
    expect(captured.requests).toHaveLength(1);
  });

  it('aborts when the user declines', async () => {
    const captured = captureIo({ status: 201, body: {} }, { confirm: async () => false });

    const code = await share(options, captured.io);

    expect(code).toBe(1);
    expect(captured.requests).toHaveLength(0);
  });

  it('requires --yes in a non-interactive shell', async () => {
    const captured = captureIo({ status: 201, body: {} }, { interactive: false });

    expect(await share(options, captured.io)).toBe(1);
    expect(captured.requests).toHaveLength(0);
    expect(captured.stderr.join('\n')).toContain('Re-run with --yes');
  });

  it('reports server rejections', async () => {
    const captured = captureIo({
      status: 422,
      body: { error: 'none of the files is a valid Prometheus rule file', rejected: [{ path: 'a.yml', reason: 'no groups key' }] },
    });

    const code = await share({ ...options, yes: true }, captured.io);

    expect(code).toBe(1);
    expect(captured.stderr).toContain('✖ Upload failed: none of the files is a valid Prometheus rule file');
    expect(captured.stderr).toContain('  - a.yml: no groups key');
  });

  it('fails when nothing can be shared', async () => {
    const captured = captureIo({ status: 201, body: {} });

    const code = await share({ ...options, paths: [path.join(root, 'prometheus/prometheus.yml')], yes: true }, captured.io);

    expect(code).toBe(1);
    expect(captured.requests).toHaveLength(0);
  });
});

describe('star invitation', () => {
  let root: string;
  let options: ShareOptions;
  const success = {
    status: 201,
    body: { id: '2026-12-02/prom-01/120000.000Z', hostname: 'prom-01', files: [{ path: 'rules/node.yml' }] },
  };

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'apa-star-'));
    await writeFile(path.join(root, 'node.yml'), ruleFile);
    options = { paths: [path.join(root, 'node.yml')], serverUrl: 'https://share.example.com', hostname: 'h', yes: false, dryRun: false };
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('offers to open the repository after a successful share', async () => {
    const captured = captureIo(success);

    expect(await share(options, captured.io)).toBe(0);
    expect(captured.questions).toEqual(['Share these files? [Y/n] ', '⭐ Star awesome-prometheus-alerts on GitHub? [Y/n] ']);
    expect(captured.opened).toEqual([GITHUB_URL]);
  });

  it('respects a refusal', async () => {
    const captured = captureIo(success, { confirm: async (question) => !question.includes('Star') });

    expect(await share(options, captured.io)).toBe(0);
    expect(captured.opened).toEqual([]);
    expect(captured.stdout.join('\n')).not.toContain(GITHUB_URL);
  });

  it('prints the link when no browser can be opened', async () => {
    const captured = captureIo(success, { openUrl: async () => false });

    await share(options, captured.io);

    expect(captured.stdout.at(-1)).toContain(GITHUB_URL);
  });

  it.each([
    ['--yes', { yes: true }, {}],
    ['a non-interactive shell', { yes: true }, { interactive: false }],
  ])('only prints the link with %s', async (_name, optionOverrides, ioOverrides) => {
    const captured = captureIo(success, ioOverrides);

    expect(await share({ ...options, ...optionOverrides }, captured.io)).toBe(0);
    expect(captured.questions).toEqual([]);
    expect(captured.opened).toEqual([]);
    expect(captured.stdout.at(-1)).toBe(`⭐ Like the project? Star it on GitHub: ${GITHUB_URL}`);
  });

  it('does not invite to star after a failed upload', async () => {
    const captured = captureIo({ status: 500, body: { error: 'boom' } });

    expect(await share(options, captured.io)).toBe(1);
    expect(captured.questions).toEqual(['Share these files? [Y/n] ']);
    expect(captured.stdout.join('\n')).not.toContain(GITHUB_URL);
  });
});

describe('shareEndpoint', () => {
  it.each([
    ['https://share.example.com', 'https://share.example.com/v1/shares'],
    ['https://example.com/prefix', 'https://example.com/prefix/v1/shares'],
    ['http://localhost:4242', 'http://localhost:4242/v1/shares'],
    ['http://127.0.0.1:4242/', 'http://127.0.0.1:4242/v1/shares'],
  ])('resolves %s', (server, expected) => {
    expect(shareEndpoint(server).toString()).toBe(expected);
  });

  it.each(['http://share.example.com', 'ftp://localhost', 'not a url'])('rejects %s', (server) => {
    expect(() => shareEndpoint(server)).toThrow();
  });

  it('resolves a Supabase functions base to the shares function', () => {
    expect(shareEndpoint('https://abcdefgh.supabase.co/functions').toString()).toBe(
      'https://abcdefgh.supabase.co/functions/v1/shares',
    );
  });

  it('resolves the default server to the shares function', () => {
    expect(shareEndpoint(DEFAULT_SERVER_URL).toString()).toBe('https://xlefpdnvlfjtzsxenuqu.supabase.co/functions/v1/shares');
  });
});
