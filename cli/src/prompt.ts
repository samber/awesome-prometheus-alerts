import { createInterface, type Interface } from 'node:readline';

export type Prompter = {
  /** Asks a yes/no question. An empty answer returns defaultYes; end of input (Ctrl+D) returns false. */
  ask: (question: string, defaultYes?: boolean) => Promise<boolean>;
  close: () => void;
};

/**
 * Reads answers from one line queue shared by every question. readline's
 * question() only sees lines typed while it waits, so piped answers buffered
 * ahead would be lost; the queue keeps them. The open interface keeps the
 * process alive until close().
 */
export function createPrompter(input: NodeJS.ReadableStream = process.stdin, output: NodeJS.WritableStream = process.stdout): Prompter {
  let readline: Interface | undefined;
  let closed = false;
  const lines: string[] = [];
  const waiting: ((line: string | undefined) => void)[] = [];

  const start = () => {
    if (readline) {
      return;
    }
    // terminal: false keeps the TTY in cooked mode: the terminal itself echoes and edits the answer.
    readline = createInterface({ input, terminal: false });
    readline.on('line', (line) => {
      const next = waiting.shift();
      if (next) {
        next(line);
      } else {
        lines.push(line);
      }
    });
    readline.on('close', () => {
      closed = true;
      for (const next of waiting.splice(0)) {
        next(undefined);
      }
    });
  };

  const nextLine = () =>
    new Promise<string | undefined>((resolve) => {
      if (lines.length > 0) {
        resolve(lines.shift());
      } else if (closed) {
        resolve(undefined);
      } else {
        waiting.push(resolve);
      }
    });

  return {
    async ask(question, defaultYes = false) {
      start();
      output.write(question);
      const answer = (await nextLine())?.trim();
      if (answer === undefined) {
        output.write('\n');
        return false;
      }
      return answer === '' ? defaultYes : /^y(es)?$/i.test(answer);
    },
    close() {
      readline?.close();
    },
  };
}
