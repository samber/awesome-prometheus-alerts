import { describe, expect, it } from 'vitest';

import { canOpenBrowser } from '../src/browser.js';

describe('canOpenBrowser', () => {
  it.each([
    ['macOS', {}, 'darwin', true],
    ['Windows', {}, 'win32', true],
    ['Linux desktop (X11)', { DISPLAY: ':0' }, 'linux', true],
    ['Linux desktop (Wayland)', { WAYLAND_DISPLAY: 'wayland-0' }, 'linux', true],
    ['headless Linux server', {}, 'linux', false],
    ['SSH session on macOS', { SSH_CONNECTION: '192.0.2.1 22 192.0.2.2 22' }, 'darwin', false],
    ['SSH session with X forwarding', { SSH_TTY: '/dev/pts/0', DISPLAY: 'localhost:10.0' }, 'linux', false],
  ] as const)('%s -> %s', (_name, env, platform, expected) => {
    expect(canOpenBrowser(env, platform)).toBe(expected);
  });
});
