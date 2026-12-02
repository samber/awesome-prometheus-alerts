import { spawn } from 'node:child_process';

/**
 * Whether a browser can be opened on the user's screen. Over SSH it would
 * open on the remote machine, and a Linux host without a display has none.
 */
export function canOpenBrowser(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): boolean {
  if (env.SSH_CONNECTION || env.SSH_TTY) {
    return false;
  }
  if (platform === 'darwin' || platform === 'win32') {
    return true;
  }
  return Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);
}

/** Opens url in the default browser. Resolves false when no browser could be launched. */
export function openUrl(url: string): Promise<boolean> {
  if (!canOpenBrowser()) {
    return Promise.resolve(false);
  }
  // explorer.exe avoids cmd.exe's quoting rules for `start "" <url>`.
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer.exe' : 'xdg-open';
  return new Promise((resolve) => {
    const child = spawn(command, [url], { stdio: 'ignore', detached: true });
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}
