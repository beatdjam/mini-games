// NORMAL mode keys: counts, the starters that wait for a second key, and the dispatch to motions.
// Visual mode reuses motionKey, so every motion works there too.
import type { EditorHost } from './context.ts';
import { adjustNumber, joinLines, put, toggleCase } from './editing.ts';
import { startInsertCommand } from './insert.ts';
import { isJump, resolveMotion, withJump } from './motion.ts';
import { isShortEdit, shortEdit } from './operator.ts';
import { addDigit, findDirection, isCountKey, operatorKey, pendingKey } from './pending.ts';
import { replayLastChange } from './replay.ts';
import { repeatSearch, searchWord, startSearch } from './search.ts';
import { redo, undo } from './undo.ts';

const INSERT_KEYS = new Set(['i', 'a', 'I', 'A', 'o', 'O']);

export function normalKey(host: EditorHost, key: string): boolean {
  if (key === 'Escape') {
    host.pending = null;
    host.count = 0;
    return true;
  }
  if (host.pending) return pendingKey(host, key);
  // the count stays for the command after the register: 2"ayy
  if (key === '"') {
    host.pending = { kind: 'register' };
    return true;
  }
  if (isCountKey(key, host.count)) return motionKey(host, key);
  const op = operatorKey(key);
  if (op) {
    host.pending = { kind: 'op', op, count: host.takeCount(), count2: 0 };
    return true;
  }
  if (isShortEdit(key)) {
    shortEdit(host, key, host.takeCount());
    return true;
  }
  if (INSERT_KEYS.has(key)) {
    startInsertCommand(host, key, host.takeCount() || 1);
    return true;
  }
  switch (key) {
    case 'r':
      host.pending = { kind: 'replace', count: host.takeCount() || 1 };
      return true;
    case 'm':
      host.count = 0;
      host.pending = { kind: 'mark' };
      return true;
    case ':':
      host.count = 0;
      host.mode = 'command';
      host.commandText = '';
      return true;
    case '.':
      replayLastChange(host, host.takeCount());
      return true;
    case 'C-a':
    case 'C-x':
      adjustNumber(host, key === 'C-a' ? 1 : -1, host.takeCount() || 1);
      return true;
    case 'p':
    case 'P':
      put(host, key === 'P', host.takeCount() || 1);
      return true;
    case 'J':
      joinLines(host, host.takeCount());
      return true;
    case '~':
      toggleCase(host, host.takeCount() || 1);
      return true;
    case 'u':
    case 'C-r':
      for (let i = host.takeCount() || 1; i > 0; i--) (key === 'u' ? undo : redo)(host);
      return true;
    case 'v':
    case 'V':
      startVisual(host, key, host.takeCount() || 1);
      return true;
    default:
      return motionKey(host, key);
  }
}

// `3v` selects three characters and `3V` three lines.
function startVisual(host: EditorHost, key: 'v' | 'V', count: number): void {
  host.anchor = { ...host.cursor };
  host.mode = key === 'v' ? 'visual' : 'visual-line';
  const motion = count > 1 ? resolveMotion(host, key === 'v' ? 'l' : 'j', count - 1) : null;
  if (motion) host.moveTo(motion.to, motion.wantedCol);
}

// Moves the cursor only. Normal and visual mode both use this, so every motion works in both.
export function motionKey(host: EditorHost, key: string): boolean {
  if (isCountKey(key, host.count)) {
    host.count = addDigit(host.count, key);
    return true;
  }
  if (key === 'g') {
    host.pending = { kind: 'g', count: host.takeCount() };
    return true;
  }
  const find = findDirection(key);
  if (find) {
    host.pending = { kind: 'find', count: host.takeCount(), ...find };
    return true;
  }
  if (key === '`' || key === "'") {
    host.count = 0;
    host.pending = { kind: 'jumpMark', linewise: key === "'" };
    return true;
  }
  const count = host.takeCount();
  if (key === '/' || key === '?') {
    startSearch(host, key, count || 1);
    return true;
  }
  if (key === 'n' || key === 'N' || key === '*' || key === '#') {
    const to = key === 'n' || key === 'N' ? repeatSearch(host, key, count || 1) : searchWord(host, key, count || 1);
    if (to) withJump(host, () => host.moveTo(to));
    return true;
  }
  const motion = resolveMotion(host, key, count);
  if (!motion) return motion === null;
  const move = (): void => host.moveTo(motion.to, motion.wantedCol);
  if (isJump(key)) withJump(host, move);
  else move();
  return true;
}
