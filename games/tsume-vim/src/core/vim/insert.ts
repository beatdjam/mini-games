// INSERT mode: the commands that enter it, the keys typed inside it, and the count repeat on Escape.
import { indentWidth } from './text.ts';
import type { EditorHost } from './context.ts';
import type { Pos } from '../../data/types.ts';
import { carryMarks, spliceLines } from './editing.ts';
import { pushUndo } from './undo.ts';

// Enters INSERT at the cursor. undoPushed: the command changed the buffer already, so the typing is part of it.
export function beginInsert(host: EditorHost, undoPushed: boolean, repeat = 1, opensLine = false): void {
  host.mode = 'insert';
  host.insertRepeat = repeat;
  host.insertOpensLine = opensLine;
  host.insertKeys = [];
  host.insertUndoPushed = undoPushed;
}

export function startInsertCommand(host: EditorHost, key: string, count = 1): void {
  host.repeatable = true;
  const { line, col } = host.cursor;
  const opensLine = key === 'o' || key === 'O';
  if (opensLine) {
    pushUndo(host);
    const at = key === 'o' ? line + 1 : line;
    spliceLines(host, at, 0, ['']);
    host.cursor = { line: at, col: 0 };
  } else {
    const cols: Record<string, number> = { i: col, a: col + 1, I: indentWidth(host.lines, line), A: host.line.length };
    host.cursor = host.normalizeInsert({ line, col: cols[key] });
  }
  beginInsert(host, opensLine, count, opensLine);
}

// Where the arrow keys go. They end the typed text: a count or `.` repeats only what is typed after them.
function arrowTarget(host: EditorHost, key: string): Pos | null {
  const { line, col } = host.cursor;
  if (key === 'ArrowLeft') return { line, col: col - 1 };
  if (key === 'ArrowRight') return { line, col: col + 1 };
  if (key === 'ArrowUp') return { line: line - 1, col: Math.min(host.wantedCol, host.lines[line - 1]?.length ?? col) };
  if (key === 'ArrowDown')
    return { line: line + 1, col: Math.min(host.wantedCol, host.lines[line + 1]?.length ?? col) };
  if (key === 'Home') return { line, col: 0 };
  if (key === 'End') return { line, col: host.line.length };
  return null;
}

export function insertKey(host: EditorHost, key: string): boolean {
  if (key === 'Escape') {
    finishInsert(host);
    return true;
  }
  const target = arrowTarget(host, key);
  if (target) {
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    const inside = target.line >= 0 && target.line < host.lines.length;
    if (inside) host.moveTo(target, vertical ? host.wantedCol : undefined);
    beginInsert(host, false);
    if (host.record) host.record = { keys: ['i'], count: 0, register: null, selection: null };
    return true;
  }
  if (!edit(host, key)) return false;
  host.insertKeys.push(key);
  return true;
}

// A typed character, Enter, Backspace or Delete. False when the key does nothing in INSERT.
function edit(host: EditorHost, key: string): boolean {
  if (key.length !== 1 && key !== 'Enter' && key !== 'Backspace' && key !== 'Delete') return false;
  const { line, col } = host.cursor;
  const text = host.line;
  if (key === 'Backspace' && line === 0 && col === 0) return true;
  if (key === 'Delete' && line === host.lines.length - 1 && col === text.length) return true;
  if (!host.insertUndoPushed) pushUndo(host);
  host.insertUndoPushed = true;
  if (key === 'Enter') {
    host.lines[line] = text.slice(0, col);
    spliceLines(host, line + 1, 0, [text.slice(col)]);
    host.cursor = { line: line + 1, col: 0 };
  } else if (key === 'Backspace' && col === 0) {
    host.cursor = { line: line - 1, col: host.lines[line - 1].length };
    carryMarks(host, line, line - 1, host.cursor.col);
    host.lines[line - 1] += text;
    spliceLines(host, line, 1);
  } else if (key === 'Backspace') {
    host.lines[line] = text.slice(0, col - 1) + text.slice(col);
    host.cursor = { line, col: col - 1 };
  } else if (key === 'Delete' && col === text.length) {
    carryMarks(host, line + 1, line, col);
    host.lines[line] += host.lines[line + 1];
    spliceLines(host, line + 1, 1);
  } else if (key === 'Delete') {
    host.lines[line] = text.slice(0, col) + text.slice(col + 1);
  } else {
    host.lines[line] = text.slice(0, col) + key + text.slice(col);
    host.cursor = { line, col: col + 1 };
  }
  return true;
}

// Escape types the text again when the insert had a count, as Vim does. `o` opens a new line each time.
function finishInsert(host: EditorHost): void {
  const again = host.insertOpensLine ? ['Enter', ...host.insertKeys] : host.insertKeys;
  for (let i = 1; i < host.insertRepeat; i++) for (const key of again) edit(host, key);
  host.mode = 'normal';
  host.cursor = host.normalizeNormal({ line: host.cursor.line, col: host.cursor.col - 1 });
}
