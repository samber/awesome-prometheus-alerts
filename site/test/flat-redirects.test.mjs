// Run after npm run build with node --test test/flat-redirects.test.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const [slug, destination] of [
  ['redis', 'databases/redis'],
  ['s.m.a.r.t-device-monitoring', 'basic-resource-monitoring/s-m-a-r-t-device-monitoring'],
]) {
  test(`the old flat link for ${slug} redirects from the Pages root`, () => {
    const file = new URL(`../dist/rules/${slug}/index.html`, import.meta.url);
    const html = readFileSync(file, 'utf8');
    assert.ok(html.includes(`url=/awesome-prometheus-alerts/rules/${destination}/`));
  });
}
