// Operators: how a motion becomes the range for d/c/y/>/<, and what is done with that range.
import type { Pos } from '../../data/types.ts';
import { before, charAt, firstNonBlank, samePos } from './text.ts';
import { inIndent } from './walker.ts';
import type { EditorHost } from './context.ts';
import type { Motion, Operator } from './types.ts';
import { indentLines, rangeText, removeRange, spliceLines } from './editing.ts';
import { beginInsert } from './insert.ts';
import { resolveMotion } from './motion.ts';
import { pushUndo } from './undo.ts';

// Runs `op` over a motion of the cursor. null is a motion that failed: nothing happens.
export function applyOperator(host: EditorHost, op: Operator, motion: Motion | null | undefined): void {
  if (!motion) return;
  if (motion.failed) {
    host.moveTo(motion.to);
    return;
  }
  const start = motion.from ?? host.cursor;
  const forward = !before(motion.to, start);
  const from = forward ? start : motion.to;
  let to = forward ? motion.to : start;
  let { inclusive, linewise } = motion;
  const empty = !linewise && samePos(from, to) && (!inclusive || (op === 'y' && charAt(host.lines, to) === ''));
  // An exclusive motion that ends in column 0 of a later line stops at the end of the previous line, and takes
  // whole lines when it starts in the indent.
  if (!linewise && !inclusive && to.col === 0 && to.line > from.line) {
    const { length } = host.lines[to.line - 1];
    to = { line: to.line - 1, col: Math.max(0, length - 1) };
    if (inIndent(host.lines, from)) linewise = true;
    else inclusive = length > 0;
  }
  // `d` over several lines takes whole lines when it would leave a blank one
  if (op === 'd' && !linewise && !empty && to.line > from.line && inIndent(host.lines, from)) {
    linewise = host.lines[to.line].slice(to.col + (inclusive ? 1 : 0)).trim() === '';
  }
  if (op !== 'y') host.repeatable = true;
  if (empty && op !== '>' && op !== '<') onNothing(host, op, from);
  else if (linewise || op === '>' || op === '<') linewiseOp(host, op, from, to.line);
  else charwiseOp(host, op, from, to, inclusive);
}

// An operator on no characters at all: `dh` in column 0, `ci"` between two quotes.
function onNothing(host: EditorHost, op: Operator, at: Pos): void {
  if (op === 'y') host.registers.store('', false);
  else pushUndo(host, at);
  host.cursor = op === 'c' ? at : host.normalizeNormal(at);
  if (op === 'c') beginInsert(host, true);
}

// dd, cc, yy, >> and <<. A count that starts on the last line has nowhere to go, and fails.
export function applyLineOp(host: EditorHost, op: Operator, count: number): void {
  const last = host.lines.length - 1;
  const { line, col } = host.cursor;
  if (count > 1 && line === last) return;
  if (op !== 'y') host.repeatable = true;
  // the cursor is in the indent, or goes there first when only this line changes
  const from = { line, col: op === 'y' || count > 1 ? col : Math.min(col, firstNonBlank(host.lines, line)) };
  linewiseOp(host, op, from, Math.min(last, line + count - 1));
}

export function linewiseOp(host: EditorHost, op: Operator, from: Pos, last: number, amount = 1): void {
  const { line } = from;
  if (op !== '>' && op !== '<') host.registers.store(host.lines.slice(line, last + 1).join('\n'), true, op !== 'y');
  if (op === 'y') {
    host.cursor = host.normalizeNormal(from);
    return;
  }
  // `2cc` starts with the lines below the first, so that is where undo goes back to
  pushUndo(host, op === 'c' && last > line ? { line: line + 1, col: from.col } : from, line + 1);
  if (op === '>' || op === '<') {
    indentLines(host, line, last, op === '>' ? 1 : -1, amount);
    return;
  }
  spliceLines(host, line, last - line + 1, op === 'c' ? [''] : []);
  // the buffer always keeps one line
  if (!host.lines.length) host.lines = [''];
  const at = Math.min(line, host.lines.length - 1);
  host.cursor = { line: at, col: firstNonBlank(host.lines, at) };
  if (op === 'c') beginInsert(host, true);
}

export function charwiseOp(host: EditorHost, op: 'd' | 'c' | 'y', from: Pos, to: Pos, inclusive: boolean): void {
  // there is nothing to delete on an empty line
  const nothing = from.line === to.line && host.lines[from.line] === '';
  if (op === 'd' && nothing) return;
  const text = rangeText(host.lines, from, to, inclusive);
  if (op === 'y' || inclusive || text) host.registers.store(text, false, op !== 'y');
  if (op !== 'y') {
    pushUndo(host, from);
    removeRange(host, from, to, inclusive);
  }
  host.cursor = op === 'c' ? from : host.normalizeNormal(from);
  if (op === 'c') beginInsert(host, true);
}

// The one-key edits that are short for an operator and a motion.
const SHORT: Record<string, [Operator, string]> = {
  x: ['d', 'l'],
  X: ['d', 'h'],
  D: ['d', '$'],
  C: ['c', '$'],
  s: ['c', 'l'],
  S: ['c', 'c'],
  Y: ['y', 'y'],
};

export const isShortEdit = (key: string): boolean => SHORT[key] !== undefined;

export function shortEdit(host: EditorHost, key: string, count: number): void {
  const [op, motion] = SHORT[key];
  if (op === motion) applyLineOp(host, op, count || 1);
  else applyOperator(host, op, resolveMotion(host, motion, count, op));
}
