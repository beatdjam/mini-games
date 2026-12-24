// Text objects: words, quoted strings and bracket blocks. In Visual mode a selection longer than one character is
// extended; otherwise the object is chosen around (or after) the cursor.
import type { Pos } from '../../data/types.ts';
import { before, isBlank, samePos } from './text.ts';
import { inIndent, unmatchedBracket, Walker, wordBackward, wordEnd, wordEndBackward, wordForward } from './walker.ts';
import type { Motion } from './types.ts';

// The cursor and, in Visual mode, the other end of the selection.
export interface ObjectView {
  lines: string[];
  cursor: Pos;
  anchor: Pos | null;
}

// `from` is where the object starts (the selection's other end in Visual mode) and `to` where the cursor goes.
export type ObjectMotion = Motion & { from: Pos };

const BLOCKS: Record<string, string> = {
  '(': '()',
  ')': '()',
  b: '()',
  '[': '[]',
  ']': '[]',
  '{': '{}',
  '}': '{}',
  B: '{}',
  '<': '<>',
  '>': '<>',
};

export function textObject(view: ObjectView, key: string, around: boolean, count: number): ObjectMotion | null {
  if (key === 'w' || key === 'W') return wordObject(view, around, key === 'W', count);
  if (key === '"' || key === "'") return quoteObject(view, key, around, count);
  const block = BLOCKS[key];
  return block ? blockObject(view, block[0], block[1], around, count) : null;
}

const range = (from: Pos, to: Pos, inclusive: boolean, failed = false): ObjectMotion => ({
  from,
  to,
  inclusive,
  linewise: false,
  failed,
});

function wordObject(view: ObjectView, around: boolean, big: boolean, count: number): ObjectMotion {
  const { lines, cursor, anchor } = view;
  const at = new Walker(lines, cursor, big);
  const fail = (): ObjectMotion => range(from, at.pos, true, true);
  // one column left, unless the line starts here
  const left = (): boolean => {
    if (at.col === 0) return false;
    at.col--;
    return true;
  };
  let from = anchor ?? cursor;
  let rest = count;
  let inclusive = true;
  let takesBlanks = false;
  if (!anchor || samePos(anchor, cursor)) {
    at.toRunStart();
    from = at.pos;
    if ((at.cls === 0) === around) {
      if (!wordEnd(at, 1, true, true)) return fail();
    } else {
      wordForward(at, 1, true);
      if (at.col === 0) at.backChar();
      else left();
      takesBlanks = around;
    }
    rest--;
  }
  for (; rest > 0; rest--) {
    inclusive = true;
    if (anchor && before(at.pos, from)) {
      if (at.backChar() === 'blocked') return fail();
      if (around !== (at.cls !== 0)) {
        if (!wordBackward(at, 1, true)) return fail();
      } else {
        if (!wordEndBackward(at, 1, true)) return fail();
        at.nextChar();
      }
    } else {
      if (at.nextChar() === 'blocked') return fail();
      if (around !== (at.cls === 0)) {
        if (!wordForward(at, 1, true) && rest > 1) return fail();
        // just past a line's end: the end of the line itself is not part of the object
        if (!left()) inclusive = false;
      } else if (!wordEnd(at, 1, true, true)) return fail();
    }
  }
  // No blanks after the word: take the ones before it, but not the indent.
  if (takesBlanks && (at.cls !== 0 || (at.col === 0 && !inclusive)) && from.col > 0) {
    const blanks = new Walker(lines, { line: from.line, col: from.col - 1 }, big);
    blanks.toRunStart();
    if (blanks.cls === 0 && blanks.col > 0) from = blanks.pos;
  }
  return range(from, at.pos, inclusive);
}

const nextQuote = (line: string, from: number, quote: string, escapes: boolean): number => {
  for (let col = from; col < line.length; col++) {
    if (escapes && line[col] === '\\') col++;
    else if (line[col] === quote) return col;
  }
  return -1;
};

// The quote before `from`, or the start of the line.
const previousQuote = (line: string, from: number, quote: string, escapes: boolean): number => {
  let col = from;
  while (col > 0) {
    col--;
    let slashes = 0;
    while (escapes && line[col - slashes - 1] === '\\') slashes++;
    if (slashes % 2) col -= slashes;
    else if (line[col] === quote) break;
  }
  return col;
};

// The string that holds `col`, pairing the quotes from the start of the line.
function quotesAround(line: string, col: number, quote: string): [number, number] | null {
  let start = 0;
  for (;;) {
    start = nextQuote(line, start, quote, false);
    if (start < 0 || start > col) return null;
    const end = nextQuote(line, start + 1, quote, true);
    if (end < 0) return null;
    if (col <= end) return [start, end];
    start = end + 1;
  }
}

function quoteObject(view: ObjectView, quote: string, around: boolean, count: number): ObjectMotion | null {
  const { lines, cursor, anchor } = view;
  const line = lines[cursor.line];
  if (anchor && anchor.line !== cursor.line) return null;
  const selecting = anchor !== null && !samePos(anchor, cursor);
  const forward = selecting && before(anchor, cursor);
  const low = selecting ? Math.min(anchor.col, cursor.col) : cursor.col;
  const high = selecting ? Math.max(anchor.col, cursor.col) : cursor.col;
  // after vi" the quotes stand just outside the selection
  const inside = selecting && low > 0 && line[low - 1] === quote && line[high + 1] === quote;
  const holdsQuote = selecting && line.slice(low, high + 1).includes(quote);

  let start = cursor.col;
  let end: number;
  if (selecting && line[start] === quote) {
    // on a quote already: go on to the next string
    if (forward) {
      start = nextQuote(line, start + 1, quote, false);
      if (start < 0) return null;
      end = nextQuote(line, start + 1, quote, true);
      if (end < 0) [start, end] = [cursor.col, start];
    } else {
      end = previousQuote(line, start, quote, false);
      if (line[end] !== quote) return null;
      start = previousQuote(line, end, quote, true);
      if (line[start] !== quote) [start, end] = [end, cursor.col];
    }
  } else if (selecting || line[start] === quote) {
    let col = start;
    if (selecting) col = forward ? nextQuote(line, col, quote, false) : previousQuote(line, col, quote, false);
    const pair = quotesAround(line, col, quote);
    if (!pair) return null;
    [start, end] = pair;
  } else {
    start = previousQuote(line, start, quote, true);
    if (line[start] !== quote) {
      start = nextQuote(line, start, quote, false);
      if (start < 0) return null;
    }
    end = nextQuote(line, start + 1, quote, true);
    if (end < 0) return null;
  }

  if (around) {
    if (end + 1 < line.length && isBlank(line[end + 1])) {
      while (end + 1 < line.length && isBlank(line[end + 1])) end++;
    } else while (start > 0 && isBlank(line[start - 1])) start--;
  }
  // vi" again, and 2i", take the quotes too
  if (!around && count < 2 && !inside) {
    start++;
    end--;
  }
  const at = (col: number): Pos => ({ line: cursor.line, col });
  if (!anchor) return end < start ? range(at(start), at(start), false) : range(at(start), at(end), true);
  if (!selecting) return range(at(start), at(Math.max(0, end)), true);
  const beside = (col: number): boolean => line[col] === quote;
  if (forward) {
    const restarts = !holdsQuote && (inside || (!beside(anchor.col) && (anchor.col === 0 || !beside(anchor.col - 1))));
    return range(restarts ? at(start) : anchor, at(end), true);
  }
  const restarts = inside || (!holdsQuote && !beside(anchor.col) && !beside(anchor.col + 1));
  return range(restarts ? at(end) : anchor, at(start), true);
}

function blockObject(
  view: ObjectView,
  open: string,
  close: string,
  around: boolean,
  count: number,
): ObjectMotion | null {
  const { lines, cursor, anchor } = view;
  const at = new Walker(lines, cursor);
  let low = cursor;
  let high = cursor;
  if (!anchor || samePos(anchor, cursor)) {
    if (open === '{') while (inIndent(lines, at.pos, 1)) if (at.next() !== 'inside') break;
    if (at.char === open) at.col++;
  } else if (before(anchor, cursor)) {
    low = anchor;
    at.pos = anchor;
  } else high = anchor;

  // the count-th block around the cursor, or else the next one after it
  const outward = unmatchedBracket(lines, at.pos, open, close, -1) !== null;
  let start: Pos | null = null;
  for (let i = 0; i < count; i++) {
    start = unmatchedBracket(lines, at.pos, open, close, outward ? -1 : 1);
    if (!start) return null;
    at.pos = start;
  }
  let end = start && unmatchedBracket(lines, start, close, open, 1);
  if (!start || !end) return null;
  if (around) return range(start, end, true);

  let from = start;
  let toLineStart = false;
  for (;;) {
    at.pos = from;
    at.nextChar();
    from = at.pos;
    toLineStart = end.col === 0;
    at.pos = end;
    at.backChar();
    // the indent before a closing brace is not part of the block
    while (open === '{' && inIndent(lines, at.pos, 1)) {
      toLineStart = true;
      if (at.backChar() !== 'inside') break;
    }
    // a selection that already is this block grows to the next one
    const same = !before(from, low) && !before(high, at.pos) && !samePos(from, at.pos);
    if (!anchor || !same) break;
    at.pos = low;
    at.backChar();
    const outer = unmatchedBracket(lines, at.pos, open, close, -1);
    end = outer && unmatchedBracket(lines, outer, close, open, 1);
    if (!outer || !end) return null;
    from = outer;
  }
  if (anchor) {
    if (toLineStart && at.char !== '') at.next();
    return range(from, at.pos, true);
  }
  if (toLineStart) {
    at.nextChar();
    return range(from, at.pos, false);
  }
  return before(at.pos, from) ? range(from, from, false) : range(from, at.pos, true);
}
