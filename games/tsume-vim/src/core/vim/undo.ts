// Undo and redo: the snapshot stacks, the limit, and the single undo kept while `.` replays a change.
import type { Pos } from '../../data/types.ts';
import { firstNonBlank } from './text.ts';
import type { EditorHost } from './context.ts';
import type { Snapshot } from './types.ts';

const UNDO_LIMIT = 200;

export const undo = (host: EditorHost): void => restore(host, host.undoStack, host.redoStack);
export const redo = (host: EditorHost): void => restore(host, host.redoStack, host.undoStack);

function restore(host: EditorHost, from: Snapshot[], to: Snapshot[]): void {
  const snap = from.pop();
  if (!snap) return;
  // the cursor before the change belongs to both ways across it
  to.push({ lines: host.lines, cursor: snap.cursor, marks: host.marks, firstLine: snap.firstLine });
  const cursor = cursorAfter(host.lines, snap);
  host.lines = [...snap.lines];
  host.marks = { ...host.marks, ...snap.marks };
  const last = host.lines.length - 1;
  host.cursor = host.normalizeNormal(
    cursor.line > last ? { line: last, col: firstNonBlank(host.lines, last) } : cursor,
  );
}

// Vim goes back to where the cursor was when that is in or next to the lines that changed; otherwise it goes to
// the first line that changed.
function cursorAfter(now: string[], snap: Snapshot): Pos {
  const { lines, cursor } = snap;
  const shorter = Math.min(now.length, lines.length);
  let first = 0;
  while (first < shorter && first < snap.firstLine && now[first] === lines[first]) first++;
  if (now.length === lines.length && now.every((line, i) => line === lines[i])) return cursor;
  let same = 0;
  while (same < shorter - first && now[now.length - 1 - same] === lines[lines.length - 1 - same]) same++;
  const end = lines.length - same;
  if (cursor.line >= first - 1 && cursor.line <= end) return cursor;
  if (first >= lines.length) return { line: first, col: 0 };
  return { line: first, col: firstNonBlank(lines, first) };
}

// Most changes start on the cursor's line or, like `o`, on the one below it.
export function pushUndo(host: EditorHost, cursor: Pos = host.cursor, firstLine = cursor.line + 1): void {
  if (host.replaying && host.undoPushedForReplay) return;
  host.undoStack.push({ lines: [...host.lines], cursor: { ...cursor }, marks: { ...host.marks }, firstLine });
  if (host.undoStack.length > UNDO_LIMIT) host.undoStack.shift();
  host.redoStack = [];
  if (host.replaying) host.undoPushedForReplay = true;
}
