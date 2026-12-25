// `.` recording and replay: remember the keys of a change and feed them back when `.` is pressed.
import type { EditorHost } from './context.ts';
import type { SelectionSize } from './types.ts';

// The keys that can start a change in NORMAL, and those that change the selection in VISUAL.
const NORMAL_STARTERS = new Set([...'xXDCsSpPJ~riaIAoOdc><', 'C-a', 'C-x']);
const VISUAL_STARTERS = new Set([...'dxcs><JpP~DXCSr']);

export function handleTracked(host: EditorHost, key: string): boolean {
  const { cursor, text, pending } = host;
  if (!host.record && !pending) {
    const visual = host.mode === 'visual' || host.mode === 'visual-line';
    if (visual ? VISUAL_STARTERS.has(key) : host.mode === 'normal' && NORMAL_STARTERS.has(key)) {
      host.record = { keys: [], count: host.count, register: host.registers.selected, selection: null };
      host.repeatable = false;
      host.lastSelection = null;
    }
  }
  host.aimed = false;
  const handled = host.handle(key);
  // a motion sets the column j and k aim for; after an operator, or anything else that moved, it is the cursor's
  const moved = host.cursor.line !== cursor.line || host.cursor.col !== cursor.col;
  const operated = pending?.kind.startsWith('op') === true && host.pending === null;
  if (host.text !== text || ((moved || operated) && !host.aimed)) host.wantedCol = host.cursor.col;
  recordKey(host, key, handled, pending?.kind === 'op' ? pending.count2 : 0);
  const idle = host.pending === null && host.mode === 'normal';
  host.registers.finishKey(idle && host.count === 0);
  return handled;
}

function recordKey(host: EditorHost, key: string, handled: boolean, count2: number): void {
  const { record, pending } = host;
  if (!record) return;
  // digits between the operator and the motion multiply the count: d3w repeats as 3dw
  if (pending?.kind === 'op' && pending.count2 !== count2) {
    record.count = (pending.count || 1) * pending.count2;
    return;
  }
  record.keys.push(key);
  if (handled && (pending || host.mode !== 'normal')) return;
  if (host.repeatable) {
    const { lastSelection: selection } = host;
    // `.` after a visual p only deletes as much again, as in Vim
    const putsOver = selection && key.toLowerCase() === 'p' && record.keys.length === 1;
    host.lastChange = { ...record, keys: putsOver ? ['d'] : record.keys, selection };
  }
  host.record = null;
}

// Repeats the last change as one undo step. A count replaces the one the change was made with, also for later;
// a change to a selection has no use for it.
export function replayLastChange(host: EditorHost, count: number): void {
  const change = host.lastChange;
  if (!change) return;
  const { selection } = change;
  if (selection) reselect(host, selection);
  else if (count > 0) host.lastChange = { ...change, count };
  host.registers.select(change.register);
  host.count = (!selection && count) || change.count;
  host.replaying = true;
  host.undoPushedForReplay = false;
  for (const [i, key] of change.keys.entries()) {
    host.handle(key);
    // the command failed here: the rest was meant for INSERT or for a prompt
    if (i < change.keys.length - 1 && host.mode === 'normal' && !host.pending) break;
  }
  host.replaying = false;
  host.undoPushedForReplay = false;
  host.pending = null;
  host.count = 0;
}

// Selects as much as before, from the cursor.
function reselect(host: EditorHost, size: SelectionSize): void {
  const { line, col } = host.cursor;
  const last = Math.min(host.lines.length - 1, line + size.lines - 1);
  host.anchor = { line, col };
  host.mode = size.mode;
  host.moveTo({ line: last, col: size.lines > 1 ? size.cols : col + size.cols - 1 }, size.cols);
}
