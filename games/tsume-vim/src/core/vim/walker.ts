// Stepping through the buffer one character at a time, and the word, paragraph and bracket motions built on it.
// The steps, and where each motion gives up, follow Vim: a line's end (col === length) is a place of its own.
import type { Pos } from '../../data/types.ts';
import { charClass, indentWidth } from './text.ts';

// What a step did: nothing (the buffer ends), moved inside the line, reached the line's end, or changed line.
type Step = 'blocked' | 'inside' | 'end' | 'line';

export class Walker {
  lines: string[];
  line: number;
  col: number;
  // WORD motions take everything between blanks as one word
  big: boolean;

  constructor(lines: string[], from: Pos, big = false) {
    this.lines = lines;
    this.line = from.line;
    this.col = from.col;
    this.big = big;
  }

  get pos(): Pos {
    return { line: this.line, col: this.col };
  }

  set pos(pos: Pos) {
    this.line = pos.line;
    this.col = pos.col;
  }

  get length(): number {
    return this.lines[this.line].length;
  }

  get char(): string {
    return this.lines[this.line][this.col] ?? '';
  }

  get cls(): 0 | 1 | 2 {
    return charClass(this.char, this.big);
  }

  get onEmptyLine(): boolean {
    return this.length === 0;
  }

  next(): Step {
    if (this.col < this.length) {
      this.col++;
      return this.col < this.length ? 'inside' : 'end';
    }
    if (this.line >= this.lines.length - 1) return 'blocked';
    this.line++;
    this.col = 0;
    return 'line';
  }

  back(): Step {
    if (this.col > 0) {
      this.col--;
      return 'inside';
    }
    if (this.line === 0) return 'blocked';
    this.line--;
    this.col = this.length;
    return 'line';
  }

  // The same steps without stopping on the end of a line that has text.
  nextChar(): Step {
    const step = this.next();
    return (step === 'end' || step === 'line') && this.col > 0 ? this.next() : step;
  }

  backChar(): Step {
    const step = this.back();
    return step === 'line' && this.col > 0 ? this.back() : step;
  }

  // Steps while the class stays `cls`; false when the buffer ended first.
  skip(cls: number, dir: 1 | -1): boolean {
    while (this.cls === cls) if ((dir > 0 ? this.next() : this.back()) === 'blocked') return false;
    return true;
  }

  // To the first character of the run the cursor is in, without leaving the line.
  toRunStart(): void {
    const { cls } = this;
    while (this.col > 0 && charClass(this.lines[this.line][this.col - 1], this.big) === cls) this.col--;
  }
}

const leftLine = (step: Step): boolean => step === 'end' || step === 'line';

// The word motions move `at` and return false where Vim beeps. stopAtLineEnd keeps an operator's last word from
// reaching into the next line.
export function wordForward(at: Walker, count: number, stopAtLineEnd = false): boolean {
  for (let left = count - 1; left >= 0; left--) {
    const { cls } = at;
    const lastLine = at.line === at.lines.length - 1;
    let step = at.next();
    if (step === 'blocked' || (leftLine(step) && lastLine)) return false;
    if (leftLine(step) && stopAtLineEnd && left === 0) return true;
    if (cls !== 0) {
      while (at.cls === cls) {
        step = at.next();
        if (step === 'blocked' || (leftLine(step) && stopAtLineEnd && left === 0)) return true;
      }
    }
    // an empty line counts as a word
    while (at.cls === 0 && !at.onEmptyLine) {
      step = at.next();
      if (step === 'blocked' || (leftLine(step) && (lastLine || (stopAtLineEnd && left === 0)))) return true;
    }
  }
  return true;
}

// stopAtWordStart: a cursor on the first character of a word does not go on to the word before (text objects).
export function wordBackward(at: Walker, count: number, stopAtWordStart = false): boolean {
  for (let i = 0; i < count; i++) {
    const { cls } = at;
    if (at.back() === 'blocked') return false;
    if (!stopAtWordStart || i > 0 || cls === at.cls || cls === 0) {
      let empty = false;
      while (at.cls === 0) {
        if (at.onEmptyLine) {
          empty = true;
          break;
        }
        if (at.back() === 'blocked') return true;
      }
      if (empty) continue;
      if (!at.skip(at.cls, -1)) return true;
    }
    at.next();
  }
  return true;
}

// stopAtWordEnd: a cursor on the last character of a word stays there (cw and text objects). stopAtEmpty: an empty
// line ends the search (text objects).
export function wordEnd(at: Walker, count: number, stopAtWordEnd = false, stopAtEmpty = false): boolean {
  for (let i = 0; i < count; i++) {
    const { cls } = at;
    if (at.next() === 'blocked') return false;
    if (at.cls === cls && cls !== 0) {
      if (!at.skip(cls, 1)) return false;
    } else if (!stopAtWordEnd || i > 0 || cls === 0) {
      let empty = false;
      while (at.cls === 0) {
        if (stopAtEmpty && at.onEmptyLine) {
          empty = true;
          break;
        }
        if (at.next() === 'blocked') return false;
      }
      if (empty) continue;
      if (!at.skip(at.cls, 1)) return false;
    }
    at.back();
  }
  return true;
}

export function wordEndBackward(at: Walker, count: number, stopAtLineStart = false): boolean {
  for (let i = 0; i < count; i++) {
    const { cls } = at;
    let step = at.back();
    if (step === 'blocked') return false;
    if (stopAtLineStart && step === 'line') return true;
    if (cls !== 0) {
      while (at.cls === cls) {
        step = at.back();
        if (step === 'blocked' || (stopAtLineStart && step === 'line')) return true;
      }
    }
    while (at.cls === 0 && !at.onEmptyLine) {
      step = at.back();
      if (step === 'blocked' || (stopAtLineStart && step === 'line')) return true;
    }
  }
  return true;
}

// `}` and `{`: the next empty line, or the end of the buffer for the last count. A line of blanks is not empty.
// atEnd is true on the last character of the buffer, which an operator then includes.
export function paragraph(lines: string[], from: Pos, dir: 1 | -1, count: number): { to: Pos; atEnd: boolean } | null {
  let { line } = from;
  for (let left = count - 1; left >= 0; left--) {
    let sawText = lines[line] !== '';
    for (;;) {
      line += dir;
      if (line < 0 || line >= lines.length) {
        if (left > 0) return null;
        line -= dir;
        break;
      }
      if (lines[line] !== '') sawText = true;
      else if (sawText) break;
    }
  }
  const atEnd = dir > 0 && line === lines.length - 1 && lines[line] !== '';
  return { to: { line, col: atEnd ? lines[line].length - 1 : 0 }, atEnd };
}

// The unmatched `find` in a direction, skipping pairs of `find` and `other`. The character at `from` is not looked at.
export function unmatchedBracket(lines: string[], from: Pos, find: string, other: string, dir: 1 | -1): Pos | null {
  const at = new Walker(lines, from);
  let depth = 0;
  while ((dir > 0 ? at.next() : at.back()) !== 'blocked') {
    if (at.char === other) depth++;
    else if (at.char === find && depth-- === 0) return at.pos;
  }
  return null;
}

const PAIRS = ['()', '[]', '{}'];

// `%`: the partner of the first bracket under or after the cursor on the line.
export function matchBracket(lines: string[], from: Pos): Pos | null {
  const line = lines[from.line];
  for (let { col } = from; col < line.length; col++) {
    const pair = PAIRS.find(p => p.includes(line[col]));
    if (!pair) continue;
    const opens = pair[0] === line[col];
    return unmatchedBracket(lines, { line: from.line, col }, pair[opens ? 1 : 0], line[col], opens ? 1 : -1);
  }
  return null;
}

export const inIndent = (lines: string[], at: Pos, extra = 0): boolean => indentWidth(lines, at.line) >= at.col + extra;
