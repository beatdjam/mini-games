// Where a motion goes and how it extends an operator. The motions read the buffer and the cursor but never change
// them.
import type { Pos } from '../../data/types.ts';
import { charAt, findCharOnLine, firstNonBlank, isBlank, lastNonBlank, samePos } from './text.ts';
import { matchBracket, paragraph, Walker, wordBackward, wordEnd, wordEndBackward, wordForward } from './walker.ts';
import type { EditorHost } from './context.ts';
import type { Motion, Operator } from './types.ts';

const exclusive = (to: Pos): Motion => ({ to, inclusive: false, linewise: false });
const inclusive = (to: Pos): Motion => ({ to, inclusive: true, linewise: false });

export const isVisual = (host: EditorHost): boolean => host.mode === 'visual' || host.mode === 'visual-line';

// The motions that `''` comes back from.
const JUMP_KEYS = new Set(['gg', 'G', 'H', 'M', 'L', '{', '}', '%']);
export const isJump = (key: string): boolean => JUMP_KEYS.has(key);

// Runs something that jumps, and remembers where from. When the cursor ends up where it was, the jump before stays.
export function withJump(host: EditorHost, run: () => void): void {
  const { lastJump } = host;
  host.lastJump = { ...host.cursor };
  run();
  if (lastJump && samePos(host.lastJump ?? host.cursor, host.cursor)) host.lastJump = lastJump;
}

export const toLine = (host: EditorHost, line: number): Motion => ({
  to: { line, col: firstNonBlank(host.lines, line) },
  inclusive: false,
  linewise: true,
});

// `n` lines down (or up). It stops at the last line, and fails only when it starts there.
function lineBy(host: EditorHost, n: number): number | null {
  const last = host.lines.length - 1;
  const { line } = host.cursor;
  if (n > 0 && line >= last) return null;
  if (n < 0 && line <= 0) return null;
  return Math.max(0, Math.min(last, line + n));
}

// The motion of `key` (`gg`, `ge`, `gE` and `g_` are one key here) with the count that was typed, 0 for none.
// null: the motion fails and nothing happens. undefined: the key is not a motion.
export function resolveMotion(host: EditorHost, key: string, count: number, op?: Operator): Motion | null | undefined {
  const { lines, cursor } = host;
  const n = count || 1;
  const { line, col } = cursor;
  const { length } = lines[line];
  // Visual mode can stand on the end of the line, after its last character
  const lastCol = (at: number): number => Math.max(0, lines[at].length - (isVisual(host) ? 0 : 1));
  switch (key) {
    case 'h':
      return exclusive({ line, col: Math.max(0, col - n) });
    case 'l':
      // an operator takes the last character of the line too
      if (op && length && col + n >= length) return inclusive({ line, col: length - 1 });
      return exclusive({ line, col: Math.min(lastCol(line), col + n) });
    case 'j':
    case 'k': {
      const at = lineBy(host, key === 'j' ? n : -n);
      if (at === null) return null;
      const to = { line: at, col: Math.min(host.wantedCol, lastCol(at)) };
      return { to, inclusive: false, linewise: true, wantedCol: host.wantedCol };
    }
    case '0':
      return exclusive({ line, col: 0 });
    case '^':
      return exclusive({ line, col: firstNonBlank(lines, line) });
    case '|':
      return { ...exclusive({ line, col: Math.min(lastCol(line), n - 1) }), wantedCol: n - 1 };
    case '$': {
      const at = lineBy(host, n - 1);
      return at === null ? null : { ...inclusive({ line: at, col: lastCol(at) }), wantedCol: Infinity };
    }
    case 'g_': {
      const at = lineBy(host, n - 1);
      return at === null ? null : inclusive({ line: at, col: lastNonBlank(lines, at) });
    }
    case '+':
    case 'Enter':
    case '-':
    case '_': {
      const at = lineBy(host, key === '_' ? n - 1 : key === '-' ? -n : n);
      if (at === null) return null;
      // `y_` leaves the cursor in its column
      return key === '_' && op === 'y' ? { to: { line: at, col }, inclusive: false, linewise: true } : toLine(host, at);
    }
    case 'gg':
    case 'G':
      return toLine(host, count ? Math.min(count, lines.length) - 1 : key === 'G' ? lines.length - 1 : 0);
    case 'H':
      return toLine(host, Math.min(lines.length, n) - 1);
    case 'M':
      return toLine(host, Math.floor((lines.length - 1) / 2));
    case 'L':
      return toLine(host, Math.max(0, lines.length - n));
    case '%': {
      if (count > 100) return null;
      if (count) return toLine(host, Math.floor((count * lines.length + 99) / 100) - 1);
      const to = matchBracket(lines, cursor);
      return to && inclusive(to);
    }
    case '{':
    case '}': {
      const found = paragraph(lines, cursor, key === '}' ? 1 : -1, n);
      if (!found?.atEnd) return found && exclusive(found.to);
      // Vim goes to the very last character. Without an operator the game stops before trailing blanks: players
      // have solved r14 with `}` alone, and those records stay reachable.
      return inclusive(op ? found.to : { line: found.to.line, col: lastNonBlank(lines, found.to.line) });
    }
    case 'w':
    case 'W':
    case 'e':
    case 'E':
      return wordMotion(host, key, n, op);
    case 'b':
    case 'B':
    case 'ge':
    case 'gE': {
      const at = new Walker(lines, cursor, key === 'B' || key === 'gE');
      const end = key[0] === 'g';
      const ok = end ? wordEndBackward(at, n) : wordBackward(at, n);
      return { ...(end ? inclusive(at.pos) : exclusive(at.pos)), failed: !ok };
    }
    case ';':
    case ',': {
      const find = host.lastFind;
      if (!find) return null;
      const dir = key === ';' ? find.dir : find.dir === 1 ? -1 : 1;
      const to = findCharOnLine(lines, cursor, find.char, dir, find.till, n, true);
      return to && (dir === 1 ? inclusive(to) : exclusive(to));
    }
    default:
      return undefined;
  }
}

function wordMotion(host: EditorHost, key: string, count: number, op?: Operator): Motion {
  const { lines, cursor } = host;
  const at = new Walker(lines, cursor, key === key.toUpperCase());
  // `cw` on a word changes to the end of the word
  const changeWord = op === 'c' && key.toLowerCase() === 'w' && !isBlank(charAt(lines, cursor));
  const toEnd = changeWord || key.toLowerCase() === 'e';
  if (toEnd) wordEnd(at, count, changeWord);
  else wordForward(at, count, op !== undefined);
  const motion = toEnd ? inclusive(at.pos) : exclusive(at.pos);
  const moved = at.line !== cursor.line || at.col !== cursor.col;
  // only Visual mode stays on the end of the line
  if (moved && !isVisual(host) && at.col > 0 && at.col === at.length) {
    return inclusive({ line: at.line, col: at.col - 1 });
  }
  return motion;
}
