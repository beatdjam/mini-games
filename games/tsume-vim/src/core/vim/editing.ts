// Changes to the buffer: the line and range helpers every edit goes through, and the edits that are not operators
// (put, J, ~, r, Ctrl-a/x).
import type { Pos } from '../../data/types.ts';
import { adjustNumber as adjustNumberInLine, firstNonBlank, joinLinesAt } from './text.ts';
import type { EditorHost } from './context.ts';
import type { Register } from './types.ts';
import { pushUndo } from './undo.ts';

const INDENT = '  ';

// Moves every mark and the last jump, or drops them where `moved` gives null.
function adjustMarks(host: EditorHost, moved: (pos: Pos) => Pos | null): void {
  const marks = Object.entries(host.marks).map(([name, pos]) => [name, moved(pos)] as const);
  host.marks = Object.fromEntries(marks.filter((mark): mark is [string, Pos] => mark[1] !== null));
  host.lastJump = host.lastJump && moved(host.lastJump);
}

// Replaces `remove` lines from `at` with `insert`. Marks below move along; marks on lines that go are dropped.
export function spliceLines(host: EditorHost, at: number, remove: number, insert: string[] = []): void {
  host.lines.splice(at, remove, ...insert);
  const shift = insert.length - remove;
  if (!shift) return;
  adjustMarks(host, pos => {
    if (pos.line >= at + remove) return { line: pos.line + shift, col: pos.col };
    return pos.line >= at + insert.length ? null : pos;
  });
}

// The marks of a line whose text now stands on another line, `by` columns further right.
export function carryMarks(host: EditorHost, from: number, to: number, by: number): void {
  adjustMarks(host, pos => (pos.line === from ? { line: to, col: Math.max(0, pos.col + by) } : pos));
}

// The column just past the end of a range on its last line. A range never reaches past the line's end.
const endCol = (lines: string[], to: Pos, inclusive: boolean): number =>
  Math.min(lines[to.line].length, to.col + (inclusive ? 1 : 0));

export function rangeText(lines: string[], from: Pos, to: Pos, inclusive: boolean): string {
  const end = endCol(lines, to, inclusive);
  if (from.line === to.line) return lines[from.line].slice(from.col, end);
  return [lines[from.line].slice(from.col), ...lines.slice(from.line + 1, to.line), lines[to.line].slice(0, end)].join(
    '\n',
  );
}

export function removeRange(host: EditorHost, from: Pos, to: Pos, inclusive: boolean): void {
  const { lines } = host;
  lines[from.line] = lines[from.line].slice(0, from.col) + lines[to.line].slice(endCol(lines, to, inclusive));
  if (to.line > from.line) carryMarks(host, to.line, from.line, from.col);
  spliceLines(host, from.line + 1, to.line - from.line);
}

// Inserts text at pos, splitting the line where the text has newlines.
export function insertText(host: EditorHost, text: string, pos: Pos): void {
  const line = host.lines[pos.line];
  const [first, ...rest] = (line.slice(0, pos.col) + text + line.slice(pos.col)).split('\n');
  host.lines[pos.line] = first;
  spliceLines(host, pos.line + 1, 0, rest);
}

// Rewrites the characters of a range, line by line.
export function mapRange(host: EditorHost, from: Pos, to: Pos, change: (text: string) => string): void {
  for (let line = from.line; line <= to.line; line++) {
    const text = host.lines[line];
    const start = line === from.line ? from.col : 0;
    const end = line === to.line ? Math.min(text.length, to.col + 1) : text.length;
    host.lines[line] = text.slice(0, start) + change(text.slice(start, end)) + text.slice(end);
  }
}

export const swapCase = (text: string): string =>
  text.replace(/./g, c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));

export function adjustNumber(host: EditorHost, delta: number, count: number): void {
  host.repeatable = true;
  const result = adjustNumberInLine(host.line, host.cursor.col, delta, count);
  // Vim counts this as a change even when the line has no number
  pushUndo(host);
  if (!result) return;
  host.lines[host.cursor.line] = result.line;
  host.cursor = { line: host.cursor.line, col: result.col };
}

// `3r#` needs three characters: with fewer left on the line it does nothing.
export function replaceChars(host: EditorHost, char: string, count: number): void {
  const { line, col } = host.cursor;
  if (col + count > host.line.length) return;
  host.repeatable = true;
  pushUndo(host);
  const to = { line, col: col + count - 1 };
  mapRange(host, host.cursor, to, text => char.repeat(text.length));
  host.cursor = to;
}

export function toggleCase(host: EditorHost, count: number): void {
  if (!host.line) return;
  host.repeatable = true;
  pushUndo(host);
  const { line, col } = host.cursor;
  mapRange(host, host.cursor, { line, col: col + count - 1 }, swapCase);
  host.cursor = host.normalizeNormal({ line, col: col + count });
}

// Joins `count` lines, at least two. `J` on the last line does nothing; a larger count joins what there is.
export function joinLines(host: EditorHost, count: number): void {
  const from = host.cursor.line;
  const left = host.lines.length - from;
  if (count <= 2 && left < 2) return;
  // `.` repeats the lines there were, not the count
  if (host.record && count > left) host.record.count = left;
  host.repeatable = true;
  pushUndo(host);
  if (left < 2) {
    host.cursor = { line: from, col: 0 };
    return;
  }
  const lines = Math.min(Math.max(2, count), left);
  const { text, col, shifts } = joinLinesAt(host.lines, from, from + lines - 1);
  shifts.forEach((by, i) => carryMarks(host, from + 1 + i, from, by));
  host.lines[from] = text;
  spliceLines(host, from + 1, lines - 1);
  host.cursor = host.normalizeNormal({ line: from, col });
}

export function indentLines(host: EditorHost, from: number, to: number, dir: 1 | -1, amount = 1): void {
  const width = INDENT.length * amount;
  for (let line = from; line <= to; line++) {
    const text = host.lines[line];
    if (text === '') continue; // empty lines get no indent
    host.lines[line] = dir > 0 ? ' '.repeat(width) + text : text.replace(new RegExp(`^ {1,${width}}`), '');
  }
  host.cursor = { line: from, col: firstNonBlank(host.lines, from) };
}

export function put(host: EditorHost, before: boolean, count: number): void {
  const register = host.registers.read();
  host.repeatable = true;
  if (!register) return;
  pushUndo(host);
  putRegister(host, register, before, count);
}

// Puts the text before or after the cursor. Lines go above or below it, or between the halves of the line when it
// is split at the cursor (a put over selected characters).
export function putRegister(host: EditorHost, reg: Register, before: boolean, count: number, splitLine = false): void {
  const { line } = host.cursor;
  const col = before ? host.cursor.col : Math.min(host.line.length, host.cursor.col + 1);
  if (reg.linewise) {
    const block = Array.from({ length: count }, () => reg.text.split('\n')).flat();
    if (splitLine) insertText(host, '\n', { line, col });
    const at = before && !splitLine ? line : line + 1;
    spliceLines(host, at, 0, block);
    host.cursor = { line: at, col: firstNonBlank(host.lines, at) };
    return;
  }
  const text = reg.text.repeat(count);
  insertText(host, text, { line, col });
  // text that spans lines leaves the cursor on its first character
  host.cursor = host.normalizeNormal({
    line,
    col: text === '' ? host.cursor.col : text.includes('\n') ? col : col + text.length - 1,
  });
}
