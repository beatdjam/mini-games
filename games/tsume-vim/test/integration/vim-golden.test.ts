// Compares the engine with the real Vim 9.1 results in vim-golden/cases.json (made by vim-golden/generate.mjs).
import { describe, expect, test } from 'vitest';
import raw from './vim-golden/cases.json?raw';
import { EditorCore } from '../../src/core/vim/core.ts';

type At = [number, number];
type Golden = {
  // `mark` is where mark m stands
  buffers: { lines: string[]; mark: At }[];
  // family, buffer, start, keys, then what Vim made of them: lines, cursor, and the unnamed register (in an array
  // when it is characters rather than lines)
  cases: [string, number, At, string, string[], At, string | [string]][];
};

const NAMES: Record<string, string> = { Esc: 'Escape', CR: 'Enter', BS: 'Backspace', Del: 'Delete' };
const keysOf = (keys: string): string[] =>
  keys
    .split(/(<(?:Esc|CR|BS|Del|C-[arx]|Arrow[A-Z][a-z]+|Home|End)>)/)
    .flatMap(part => (/^<.+>$/.test(part) ? [NAMES[part.slice(1, -1)] ?? part.slice(1, -1)] : [...part]));
const pos = ([line, col]: At) => ({ line, col });

// cases.json is written by generate.mjs in exactly this shape
const { buffers, cases } = JSON.parse(raw) as Golden;

describe('vim golden', () => {
  for (const family of new Set(cases.map(c => c[0]))) {
    const group = cases.filter(c => c[0] === family);
    test(family, () => {
      const failures: string[] = [];
      for (const [, buffer, start, keys, ...vim] of group) {
        const { lines, mark } = buffers[buffer];
        const editor = new EditorCore(lines, pos(start), { m: pos(mark) });
        editor.lastJump = pos(start);
        editor.registers.unnamed = { text: '', linewise: false };
        const unhandled = keysOf(keys).filter(key => !editor.feed(key));
        const { text, linewise } = editor.registers.unnamed;
        const register = linewise ? `${text}\n` : [text];
        const ours = [editor.lines, [editor.cursor.line, editor.cursor.col], register];
        if (!unhandled.length && JSON.stringify(ours) === JSON.stringify(vim)) continue;
        failures.push(
          `${JSON.stringify(lines)} @${start} ${keys} ${unhandled.length ? `(unhandled ${unhandled})` : ''}\n` +
            `  engine ${JSON.stringify(ours)}\n  vim    ${JSON.stringify(vim)}`,
        );
      }
      expect(failures, `${family}: ${failures.length} of ${group.length} cases differ`).toEqual([]);
    });
  }
});
