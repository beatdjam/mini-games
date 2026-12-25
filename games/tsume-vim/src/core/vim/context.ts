// The state the split Vim modules share. EditorCore implements this interface and hands itself to each module.
// It has state and cursor helpers only: a module that needs another module's operation imports it.
import type { Pos } from '../../data/types.ts';
import type { Registers } from './registers.ts';
import type { Change, Find, Mode, Operator, Pending, Search, SelectionSize, Snapshot } from './types.ts';

// The largest count a key sequence can build.
export const MAX_COUNT = 9999;

export interface EditorHost {
  lines: string[];
  cursor: Pos;
  // the column j and k aim for, kept while they cross shorter lines (Infinity after `$`)
  wantedCol: number;
  // whether the key being handled set wantedCol
  aimed: boolean;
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
  // the mode to go back to after a search, so / in visual keeps the selection
  searchReturn: Mode;
  searchCount: number;
  // the operator waiting for the pattern after / or ?
  searchOperator: Operator | null;
  undoStack: Snapshot[];
  redoStack: Snapshot[];
  // the change being typed, and the last finished one (for `.`)
  record: Change | null;
  lastChange: Change | null;
  // set by every command that `.` can repeat, once it runs
  repeatable: boolean;
  lastSelection: SelectionSize | null;
  replaying: boolean;
  undoPushedForReplay: boolean;
  // how many times the text typed in the current insert is repeated (3i#), and its keys
  insertRepeat: number;
  insertKeys: string[];
  insertOpensLine: boolean;
  // false until the current insert changes something: only then can `u` take it back
  insertUndoPushed: boolean;
  readonly registers: Registers;
  readonly text: string;
  readonly line: string;

  handle(key: string): boolean;
  takeCount(): number;
  moveTo(pos: Pos, wantedCol?: number): void;
  normalizeNormal(pos: Pos): Pos;
  normalizeInsert(pos: Pos): Pos;
}
