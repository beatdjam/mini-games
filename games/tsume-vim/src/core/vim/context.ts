// The state the split Vim modules share. EditorCore implements this interface and hands itself to each module.
// It has state and cursor helpers only: a module that needs another module's operation imports it.
import type { Pos } from '../../data/types.ts';
import type { Registers } from './registers.ts';
import type { Find, Mode, Operator, Pending, Search, Snapshot } from './types.ts';

// The largest count a key sequence can build.
export const MAX_COUNT = 9999;

export interface EditorHost {
  lines: string[];
  cursor: Pos;
  mode: Mode;
  anchor: Pos | null;
  marks: Record<string, Pos>;
  lastJump: Pos | null;
  // the text typed after / or ?, and after :
  searchText: string;
  searchDirection: 1 | -1;
  commandText: string;
  pending: Pending | null;
  count: number;
  lastFind: Find | null;
  lastSearch: Search | null;
  searchReturn: Mode;
  operatorSearch: { op: Operator; count: number } | null;
  undoStack: Snapshot[];
  redoStack: Snapshot[];
  record: string[] | null;
  recordText: string;
  lastChange: string[] | null;
  replaying: boolean;
  undoPushedForReplay: boolean;
  insertRepeat: number;
  insertStartLine: number;
  insertStartOffset: number;
  insertOpensLine: boolean;
  readonly registers: Registers;
  readonly text: string;
  readonly line: string;

  handle(key: string): boolean;
  takeCount(): number;
  moveTo(pos: Pos): void;
  normalizeNormal(pos: Pos): Pos;
  normalizeInsert(pos: Pos): Pos;
}
