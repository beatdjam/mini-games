// The pending-key table: once a key starts something (an operator, `g`, `f`, `m`, `r`, ...), the next key is
// looked up by the kind of pending state and finishes or extends it.
import { findCharOnLine, firstNonBlank, isDigit } from './text.ts';
import { MAX_COUNT } from './context.ts';
import type { EditorHost } from './context.ts';
import type { Motion, Operator, Pending } from './types.ts';
import { replaceChars } from './editing.ts';
import { isJump, resolveMotion, withJump } from './motion.ts';
import { textObject } from './objects.ts';
import { applyLineOp, applyOperator } from './operator.ts';
import { startSearch, repeatSearch, searchWord } from './search.ts';

// visual.ts finishes `vi` / `va` and a visual `r` itself: they act on the selection.
type VisualKind = 'visualText' | 'visualReplace';
type Kind = Exclude<Pending['kind'], VisualKind>;
type Handler<K extends Kind> = (host: EditorHost, pending: Extract<Pending, { kind: K }>, key: string) => boolean;

const HANDLERS: { [K in Kind]: Handler<K> } = {
  op: handleOp,
  opFind: handleOpFind,
  opG: handleOpG,
  opMark: handleOpMark,
  opText: handleOpText,
  register: handleRegister,
  g: handleG,
  mark: handleMark,
  jumpMark: handleJumpMark,
  find: handleFind,
  replace: handleReplace,
};

// Every handler starts with nothing pending, and sets it again when it needs another key.
export function pendingKey(host: EditorHost, key: string): boolean {
  const { pending } = host;
  if (!pending || pending.kind === 'visualText' || pending.kind === 'visualReplace') return false;
  host.pending = null;
  if (key === 'Escape') {
    host.count = 0;
    return true;
  }
  // the table pairs each kind with its own handler, which the index type cannot say
  const handler = HANDLERS[pending.kind] as Handler<Kind>;
  return handler(host, pending, key);
}

// Whether `key` adds a digit to a count that is `count` so far (0 is a digit only after another).
export const isCountKey = (key: string, count: number): boolean => isDigit(key) && (key !== '0' || count > 0);
export const addDigit = (count: number, key: string): number => Math.min(MAX_COUNT, count * 10 + Number(key));

export const findDirection = (key: string): { dir: 1 | -1; till: boolean } | null => {
  const at = 'fFtT'.indexOf(key);
  return key.length !== 1 || at < 0 ? null : { dir: at % 2 ? -1 : 1, till: at > 1 };
};

type Of<K extends Pending['kind']> = Extract<Pending, { kind: K }>;

function handleOp(host: EditorHost, pending: Of<'op'>, key: string): boolean {
  const { op } = pending;
  if (isCountKey(key, pending.count2)) {
    host.pending = { ...pending, count2: addDigit(pending.count2, key) };
    return true;
  }
  const typed = pending.count > 0 || pending.count2 > 0;
  const total = (pending.count || 1) * (pending.count2 || 1);
  const count = typed ? total : 0;
  if (key === op) {
    applyLineOp(host, op, total);
    return true;
  }
  const find = findDirection(key);
  if (find) {
    host.pending = { kind: 'opFind', op, count, ...find };
    return true;
  }
  if (key === '/' || key === '?') {
    startSearch(host, key, total, op);
    return true;
  }
  if (key === 'n' || key === 'N' || key === '*' || key === '#') {
    const to = key === 'n' || key === 'N' ? repeatSearch(host, key, total) : searchWord(host, key, total);
    if (to) withJump(host, () => applyOperator(host, op, { to, inclusive: false, linewise: false }));
    return true;
  }
  if (key === "'" || key === '`') {
    host.pending = { kind: 'opMark', op, linewise: key === "'" };
    return true;
  }
  if (key === 'i' || key === 'a') {
    host.pending = { kind: 'opText', op, around: key === 'a', count: total };
    return true;
  }
  if (key === 'g') {
    host.pending = { kind: 'opG', op, count };
    return true;
  }
  return operateTo(host, op, key, count);
}

function find(host: EditorHost, pending: Of<'find'> | Of<'opFind'>, key: string): Motion | null {
  const { dir, till, count } = pending;
  // Vim remembers the character even when the search fails, for ; and ,
  host.lastFind = { char: key, dir, till };
  const to = findCharOnLine(host.lines, host.cursor, key, dir, till, count);
  return to && { to, inclusive: dir === 1, linewise: false };
}

function handleOpFind(host: EditorHost, pending: Of<'opFind'>, key: string): boolean {
  if (key.length !== 1) return false;
  applyOperator(host, pending.op, find(host, pending, key));
  return true;
}

function handleFind(host: EditorHost, pending: Of<'find'>, key: string): boolean {
  if (key.length !== 1) return false;
  const motion = find(host, pending, key);
  if (motion) host.moveTo(motion.to);
  return true;
}

function handleOpG(host: EditorHost, pending: Of<'opG'>, key: string): boolean {
  return operateTo(host, pending.op, `g${key}`, pending.count);
}

function operateTo(host: EditorHost, op: Operator, key: string, count: number): boolean {
  const motion = resolveMotion(host, key, count, op);
  if (motion && isJump(key)) withJump(host, () => applyOperator(host, op, motion));
  else applyOperator(host, op, motion);
  return motion !== undefined;
}

function handleG(host: EditorHost, pending: Of<'g'>, key: string): boolean {
  const motion = resolveMotion(host, `g${key}`, pending.count);
  if (motion) {
    const move = (): void => host.moveTo(motion.to, motion.wantedCol);
    if (key === 'g') withJump(host, move);
    else move();
  }
  return motion !== undefined;
}

function handleOpText(host: EditorHost, pending: Of<'opText'>, key: string): boolean {
  const view = { lines: host.lines, cursor: host.cursor, anchor: null };
  applyOperator(host, pending.op, textObject(view, key, pending.around, pending.count));
  return true;
}

function handleRegister(host: EditorHost, _pending: Of<'register'>, key: string): boolean {
  if (!/^[a-zA-Z"]$/.test(key)) return false;
  host.registers.select(key);
  return true;
}

function handleMark(host: EditorHost, _pending: Of<'mark'>, key: string): boolean {
  if (!/^[a-z]$/.test(key)) return false;
  host.marks[key] = { ...host.cursor };
  return true;
}

function markMotion(host: EditorHost, name: string, linewise: boolean): Motion | null {
  const mark = name === "'" || name === '`' ? host.lastJump : host.marks[name];
  if (!mark) return null;
  const line = Math.min(mark.line, host.lines.length - 1);
  const col = linewise ? firstNonBlank(host.lines, line) : Math.min(mark.col, Math.max(0, host.lines[line].length - 1));
  return { to: { line, col }, inclusive: false, linewise };
}

function handleOpMark(host: EditorHost, pending: Of<'opMark'>, key: string): boolean {
  const motion = markMotion(host, key, pending.linewise);
  if (motion) withJump(host, () => applyOperator(host, pending.op, motion));
  return true;
}

function handleJumpMark(host: EditorHost, pending: Of<'jumpMark'>, key: string): boolean {
  const motion = markMotion(host, key, pending.linewise);
  if (motion) withJump(host, () => host.moveTo(motion.to));
  return true;
}

function handleReplace(host: EditorHost, pending: Of<'replace'>, key: string): boolean {
  if (key.length !== 1) return false;
  replaceChars(host, key, pending.count);
  return true;
}

export const operatorKey = (key: string): Operator | null =>
  key === 'd' || key === 'c' || key === 'y' || key === '>' || key === '<' ? key : null;
