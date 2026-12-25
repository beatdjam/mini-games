import type { Pos } from '../../data/types.ts';

export type Mode = 'normal' | 'insert' | 'visual' | 'visual-line' | 'search' | 'command';

export type Operator = 'd' | 'c' | 'y' | '>' | '<';

// The buffer before a change, where the cursor was then, and the first line the change may touch.
export interface Snapshot {
  lines: string[];
  cursor: Pos;
  marks: Record<string, Pos>;
  firstLine: number;
}

export interface Register {
  text: string;
  linewise: boolean;
}

// `count` is the count typed before the key, 0 for none.
export type Pending =
  | { kind: 'op'; op: Operator; count: number; count2: number }
  | { kind: 'opFind'; op: Operator; count: number; dir: 1 | -1; till: boolean }
  | { kind: 'opG'; op: Operator; count: number }
  | { kind: 'opMark'; op: Operator; linewise: boolean }
  | { kind: 'opText'; op: Operator; around: boolean; count: number }
  | { kind: 'visualText'; around: boolean; count: number }
  | { kind: 'visualReplace' }
  | { kind: 'register' }
  | { kind: 'g'; count: number }
  | { kind: 'mark' }
  | { kind: 'jumpMark'; linewise: boolean }
  | { kind: 'find'; dir: 1 | -1; till: boolean; count: number }
  | { kind: 'replace'; count: number };

export interface Motion {
  // text objects name both ends; ordinary motions start at the cursor
  from?: Pos;
  to: Pos;
  inclusive: boolean;
  linewise: boolean;
  // the cursor moves as far as it can, but an operator does nothing
  failed?: boolean;
  // the column j and k aim for afterwards, when it is not the one the cursor lands on
  wantedCol?: number;
}

export interface Search {
  pattern: string;
  dir: 1 | -1;
  wholeWord: boolean;
}

export interface Find {
  char: string;
  dir: 1 | -1;
  till: boolean;
}

// The size of a selection, for `.`: it selects as much again from the cursor. `cols` is the number of characters on
// one line, or the last column when the selection has several lines (Infinity after `$`).
export interface SelectionSize {
  mode: 'visual' | 'visual-line';
  lines: number;
  cols: number;
}

// A change as `.` repeats it. The keys leave out the counts and the register.
export interface Change {
  keys: string[];
  count: number;
  register: string | null;
  selection: SelectionSize | null;
}
