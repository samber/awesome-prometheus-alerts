import { PassThrough } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createPrompter } from '../src/prompt.js';

function prompter() {
  const input = new PassThrough();
  const output = new PassThrough();
  return { input, prompter: createPrompter(input, output) };
}

describe('createPrompter', () => {
  it('keeps answers buffered for later questions', async () => {
    const { input, prompter: p } = prompter();
    input.write('y\nn\n');

    await expect(p.ask('first? ')).resolves.toBe(true);
    await expect(p.ask('second? ', true)).resolves.toBe(false);
    p.close();
  });

  it('applies the default to an empty answer', async () => {
    const { input, prompter: p } = prompter();
    input.write('\n\n');

    await expect(p.ask('default no? ')).resolves.toBe(false);
    await expect(p.ask('default yes? ', true)).resolves.toBe(true);
    p.close();
  });

  it('treats end of input (Ctrl+D) as no instead of throwing', async () => {
    const { input, prompter: p } = prompter();

    const answer = p.ask('question? ', true);
    input.end();

    await expect(answer).resolves.toBe(false);
    await expect(p.ask('another? ', true)).resolves.toBe(false);
    p.close();
  });
});
