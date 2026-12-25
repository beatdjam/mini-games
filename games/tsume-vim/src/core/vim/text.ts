// Pure text calculations shared by the editor: positions, character classes, find on a line, numbers, joining.
// Everything takes `lines` and a position, so none of it depends on the editor's mode or registers.
import type { Pos } from '../../data/types.ts';

export const isBlank = (ch: string): boolean => ch === '' || /\s/.test(ch);

export const isDigit = (key: string): boolean => key.length === 1 && key >= '0' && key <= '9';

// 0 = blank, 1 = word (letters, digits, _), 2 = punctuation
export const charClass = (ch: string, big: boolean): 0 | 1 | 2 => {
  if (isBlank(ch)) return 0;
  if (big) return 1;
  return /[A-Za-z0-9_]/.test(ch) ? 1 : 2;
};

export const before = (a: Pos, b: Pos): boolean => a.line < b.line || (a.line === b.line && a.col < b.col);

export const samePos = (a: Pos, b: Pos): boolean => a.line === b.line && a.col === b.col;

export function offsetOf(lines: string[], pos: Pos): number {
  let at = 0;
  for (let line = 0; line < pos.line; line++) at += lines[line].length + 1;
  return at + pos.col;
}

export function posAt(lines: string[], offset: number): Pos {
  let left = offset;
  for (let line = 0; line < lines.length; line++) {
    const length = lines[line].length;
    if (left <= length) return { line, col: left };
    left -= length + 1;
  }
  const line = lines.length - 1;
  return { line, col: lines[line].length };
}

// The width of the blanks at the start of a line; the whole length when the line has nothing else.
export function indentWidth(lines: string[], line: number): number {
  const text = lines[line] ?? '';
  const at = text.search(/\S/);
  return at < 0 ? text.length : at;
}

// Where a line motion puts the cursor: the first non-blank, or the last blank of a blank line.
export function firstNonBlank(lines: string[], line: number): number {
  return Math.min(indentWidth(lines, line), Math.max(0, (lines[line] ?? '').length - 1));
}

export function lastNonBlank(lines: string[], line: number): number {
  const text = lines[line] ?? '';
  let col = text.length - 1;
  while (col >= 0 && /\s/.test(text[col])) col--;
  return Math.max(0, col);
}

export const charAt = (lines: string[], pos: Pos): string => lines[pos.line]?.[pos.col] ?? '';

// The nth `char` after (or before) `from` on its line, or null. `till` stops one short of it. A repeated till
// (`;` and `,`) skips a character it already stands next to.
export function findCharOnLine(
  lines: string[],
  from: Pos,
  char: string,
  dir: 1 | -1,
  till: boolean,
  count: number,
  repeated = false,
): Pos | null {
  const line = lines[from.line] ?? '';
  let col = from.col;
  if (repeated && till && count <= 1 && line[col + dir] === char) col += dir;
  for (let i = 0; i < Math.max(1, count); i++) {
    col += dir;
    while (col >= 0 && col < line.length && line[col] !== char) col += dir;
    if (col < 0 || col >= line.length) return null;
  }
  return { line: from.line, col: till ? col - dir : col };
}

// The word `*` and `#` look for: the keyword under or after the cursor, else the other characters there.
export function wordAt(lines: string[], from: Pos): { text: string; col: number; keyword: boolean } | null {
  const line = lines[from.line] ?? '';
  for (const wanted of [1, 2]) {
    const is = (col: number): boolean => col < line.length && charClass(line[col], false) === wanted;
    let start = from.col;
    while (start < line.length && !is(start)) start++;
    if (!is(start)) continue;
    while (start > 0 && is(start - 1)) start--;
    let end = start;
    while (is(end)) end++;
    return { text: line.slice(start, end), col: start, keyword: wanted === 1 };
  }
  return null;
}

export function replaceFirst(text: string, old: string, next: string): string {
  const at = text.indexOf(old);
  return at < 0 ? text : text.slice(0, at) + next + text.slice(at + old.length);
}

export function replaceAll(text: string, old: string, next: string): string {
  return text.split(old).join(next);
}

interface NumberMatch {
  index: number;
  length: number;
  value: number;
  raw: string;
  hex: boolean;
}

// Ctrl-a / Ctrl-x: the number under the cursor, else the next one on the line.
export function adjustNumber(
  line: string,
  col: number,
  delta: number,
  count: number,
): { line: string; col: number } | null {
  let onNumber: NumberMatch | null = null;
  let after: NumberMatch | null = null;
  for (const match of line.matchAll(/0[xX][0-9a-fA-F]+|-?\d+/g)) {
    const raw = match[0];
    const hex = raw.startsWith('0x') || raw.startsWith('0X');
    const found = {
      index: match.index,
      length: raw.length,
      value: hex ? Number.parseInt(raw.slice(2), 16) : Number(raw),
      raw,
      hex,
    };
    if (col >= found.index && col < found.index + found.length) {
      onNumber = found;
      break;
    }
    if (found.index >= col && !after) after = found;
  }
  const target = onNumber ?? after;
  if (!target) return null;
  const value = target.value + delta * count;
  let next: string;
  if (target.hex) {
    const prefix = target.raw.slice(0, 2);
    const width = target.raw.length - 2;
    const digits = Math.max(0, value).toString(16).padStart(width, '0');
    // Vim keeps the case of the letters the number was written with
    next = prefix + (/[A-F]/.test(target.raw.slice(2)) ? digits.toUpperCase() : digits);
  } else {
    next = String(value);
    if (target.raw.replace('-', '').startsWith('0') && target.raw.length > 1) {
      const width = target.raw.replace('-', '').length;
      const sign = next.startsWith('-') ? '-' : '';
      next = sign + next.replace('-', '').padStart(width, '0');
    }
  }
  const colAfter = target.index + next.length - 1;
  return { line: line.slice(0, target.index) + next + line.slice(target.index + target.length), col: colAfter };
}

// Joins lines for J. `col` is where the last piece was added, for the cursor, and `shifts` how far to the right the
// text of each line after the first went, for the marks on it.
export function joinLinesAt(
  lines: string[],
  from: number,
  to: number,
): { text: string; col: number; shifts: number[] } {
  const shifts: number[] = [];
  let text = lines[from];
  let col = text.length;
  let end = text.slice(-1);
  for (let line = from + 1; line <= to; line++) {
    const next = lines[line].trimStart();
    // the space goes by the end of the line just before, so a blank line in between adds one
    const space = text !== '' && next !== '' && !next.startsWith(')') && !/\s/.test(end) ? ' ' : '';
    col = text.length;
    text += space + next;
    shifts.push(text.length - lines[line].length);
    end = next.slice(-1);
  }
  return { text, col, shifts };
}
