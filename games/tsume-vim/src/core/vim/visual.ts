// VISUAL and VISUAL LINE: extending the selection, text objects, and the keys that act on the selection.
import type { Pos } from '../../data/types.ts';
import { before, charAt } from './text.ts';
import type { EditorHost } from './context.ts';
import type { SelectionSize } from './types.ts';
import { joinLines, mapRange, putRegister, rangeText, removeRange, spliceLines, swapCase } from './editing.ts';
import { motionKey } from './normal.ts';
import { textObject } from './objects.ts';
import { charwiseOp, linewiseOp } from './operator.ts';
import { pendingKey } from './pending.ts';
import { pushUndo } from './undo.ts';

const SELECTION_KEYS = new Set([...'dxycs><JpP~DXYCS']);
// The operator each key runs; the capitals take whole lines.
const OPERATORS: Record<string, string> = { x: 'd', X: 'd', D: 'd', s: 'c', S: 'c', C: 'c', Y: 'y' };

function leaveVisual(host: EditorHost): void {
  host.mode = 'normal';
  host.anchor = null;
  host.cursor = host.normalizeNormal(host.cursor);
}

export function visualKey(host: EditorHost, key: string): boolean {
  const { pending } = host;
  if (pending?.kind === 'visualText') {
    host.pending = null;
    if (key === 'Escape') leaveVisual(host);
    else selectObject(host, key, pending.around, pending.count);
    return true;
  }
  if (pending?.kind === 'visualReplace') {
    host.pending = null;
    if (key === 'Escape') return true;
    if (key.length !== 1) return false;
    applyVisual(host, 'r', key);
    return true;
  }
  if (pending) return pendingKey(host, key);
  const [own, other] = host.mode === 'visual' ? ['v', 'V'] : ['V', 'v'];
  if (key === 'Escape' || key === own) {
    host.count = 0;
    leaveVisual(host);
    return true;
  }
  if (key === other) {
    host.count = 0;
    host.mode = key === 'v' ? 'visual' : 'visual-line';
    return true;
  }
  if (key === 'i' || key === 'a') {
    host.pending = { kind: 'visualText', around: key === 'a', count: host.takeCount() || 1 };
    return true;
  }
  if (key === '"') {
    host.pending = { kind: 'register' };
    return true;
  }
  if (key === 'r') {
    host.count = 0;
    host.pending = { kind: 'visualReplace' };
    return true;
  }
  if (key === 'o') {
    host.count = 0;
    if (host.anchor) [host.anchor, host.cursor] = [host.cursor, host.anchor];
    return true;
  }
  if (SELECTION_KEYS.has(key)) {
    applyVisual(host, key);
    return true;
  }
  return motionKey(host, key);
}

function selectObject(host: EditorHost, key: string, around: boolean, count: number): void {
  const found = textObject({ lines: host.lines, cursor: host.cursor, anchor: host.anchor }, key, around, count);
  if (!found) return;
  host.anchor = found.from;
  if (!found.failed) host.mode = 'visual';
  host.moveTo(found.to);
}

interface Selection {
  from: Pos;
  to: Pos;
  inclusive: boolean;
}

// The selected characters. On the end of a line the selection takes the line break too, when there is one.
function selected(host: EditorHost): Selection {
  const anchor = host.anchor ?? host.cursor;
  const forward = !before(host.cursor, anchor);
  const from = forward ? anchor : host.cursor;
  const to = forward ? host.cursor : anchor;
  if (charAt(host.lines, to) !== '') return { from, to, inclusive: true };
  if (to.line === host.lines.length - 1) return { from, to, inclusive: false };
  return { from, to: { line: to.line + 1, col: 0 }, inclusive: false };
}

function sizeOf(host: EditorHost, { from, to }: { from: Pos; to: Pos }): SelectionSize {
  const lines = to.line - from.line + 1;
  const cols = host.wantedCol === Infinity ? Infinity : lines > 1 ? to.col : to.col - from.col + 1;
  return { mode: host.mode === 'visual-line' ? 'visual-line' : 'visual', lines, cols };
}

function applyVisual(host: EditorHost, key: string, char = ''): void {
  const count = host.takeCount() || 1;
  const anchor = host.anchor ?? host.cursor;
  const { cursor } = host;
  const [low, high] = before(cursor, anchor) ? [cursor, anchor] : [anchor, cursor];
  host.lastSelection = sizeOf(host, { from: low, to: high });
  const { from, to, inclusive } = selected(host);
  const op = OPERATORS[key] ?? key;
  const lines = host.mode === 'visual-line' || (key !== key.toLowerCase() && key !== 'J' && key !== 'P');
  if (op !== 'y') host.repeatable = true;
  host.mode = 'normal';
  host.anchor = null;
  const start = lines ? { line: low.line, col: 0 } : low;
  // a selection of lines made upwards keeps the cursor's column for y and ~
  const keepsCol = cursor.line < anchor.line && (op === 'y' || op === '~');
  const after = keepsCol ? low : start;
  if (op === '>' || op === '<') {
    linewiseOp(host, op, start, high.line, count);
  } else if (op === 'J') {
    host.cursor = start;
    joinLines(host, high.line - low.line + 1);
  } else if (op === 'p' || op === 'P') {
    putOver(host, op === 'P', count, lines ? null : { from, to, inclusive }, low.line, high.line);
  } else if (op === '~' || op === 'r') {
    pushUndo(host, after);
    const end = lines ? { line: high.line, col: Infinity } : high;
    mapRange(host, start, end, op === 'r' ? text => char.repeat(text.length) : swapCase);
    host.cursor = host.normalizeNormal(after);
  } else if (op === 'd' || op === 'c' || op === 'y') {
    if (lines) linewiseOp(host, op, after, high.line);
    else charwiseOp(host, op, from, to, inclusive);
  }
}

// p and P over a selection (null: whole lines). P leaves the unnamed register as it was.
function putOver(
  host: EditorHost,
  keepRegister: boolean,
  count: number,
  selection: Selection | null,
  first: number,
  last: number,
): void {
  const register = host.registers.read();
  const { unnamed } = host.registers;
  const at = selection?.from ?? { line: first, col: 0 };
  const everyLine = !selection && last - first + 1 === host.lines.length;
  pushUndo(host, at);
  if (selection) {
    host.registers.store(rangeText(host.lines, at, selection.to, selection.inclusive), false);
    removeRange(host, at, selection.to, selection.inclusive);
  } else {
    host.registers.store(host.lines.slice(first, last + 1).join('\n'), true);
    spliceLines(host, first, last - first + 1);
    if (everyLine) host.lines = [''];
  }
  host.cursor = host.normalizeNormal(at);
  if (keepRegister) host.registers.unnamed = unnamed;
  if (!register) return;
  // when the delete reached the end of the line or of the buffer, put after what is left
  const before = selection ? host.cursor.col >= at.col : host.cursor.line >= first;
  putRegister(host, { ...register, linewise: register.linewise || !selection }, before, count, selection !== null);
  if (everyLine) host.lines.pop();
}
