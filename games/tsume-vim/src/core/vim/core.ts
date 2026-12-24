// The internal state of the Vim editor: buffer, cursor, mode, pending key, registers, undo stacks and `.`
// recording. The role modules receive this as an `EditorHost`; `Editor` keeps it hidden from callers.
import type { Pos } from '../../data/types.ts';
import { before } from './text.ts';
import { Registers } from './registers.ts';
import type { Change, Find, Mode, Operator, Pending, Search, SelectionSize, Snapshot } from './types.ts';
import type { EditorHost } from './context.ts';
import { normalKey } from './normal.ts';
import { commandKey } from './command.ts';
import { insertKey } from './insert.ts';
import { visualKey } from './visual.ts';
import { searchKey } from './search.ts';
import { handleTracked } from './replay.ts';

export class EditorCore implements EditorHost {
  lines: string[];
  cursor: Pos;
  wantedCol = 0;
  aimed = false;
  mode: Mode = 'normal';
  anchor: Pos | null = null;
  readonly registers = new Registers();
  // the text typed after / or ?, shown by the status line while mode is 'search'
  searchText = '';
  searchDirection: 1 | -1 = 1;
  commandText = '';
  marks: Record<string, Pos> = {};
  lastJump: Pos | null = null;

  pending: Pending | null = null;
  count = 0;
  lastFind: Find | null = null;
  lastSearch: Search | null = null;
  searchReturn: Mode = 'normal';
  searchCount = 1;
  searchOperator: Operator | null = null;
  undoStack: Snapshot[] = [];
  redoStack: Snapshot[] = [];
  record: Change | null = null;
  lastChange: Change | null = null;
  repeatable = false;
  lastSelection: SelectionSize | null = null;
  replaying = false;
  undoPushedForReplay = false;
  insertRepeat = 1;
  insertKeys: string[] = [];
  insertOpensLine = false;
  insertUndoPushed = false;

  constructor(lines: string[], cursor: Pos, marks: Record<string, Pos> = {}) {
    this.lines = lines.length ? [...lines] : [''];
    this.cursor = this.normalizeNormal(cursor);
    this.wantedCol = this.cursor.col;
    for (const [name, pos] of Object.entries(marks)) this.marks[name] = this.normalizeNormal(pos);
  }

  get text(): string {
    return this.lines.join('\n');
  }

  get line(): string {
    return this.lines[this.cursor.line] ?? '';
  }

  feed(key: string): boolean {
    return handleTracked(this, key);
  }

  get pendingText(): string {
    const pending = this.pending;
    if (!pending) return '';
    if (pending.kind === 'register') return '"';
    if (pending.kind === 'op') return pending.op;
    if (pending.kind === 'opFind' || pending.kind === 'opG' || pending.kind === 'opMark') return pending.op;
    if (pending.kind === 'opText') return `${pending.op}${pending.around ? 'a' : 'i'}`;
    if (pending.kind === 'g') return 'g';
    if (pending.kind === 'find') return pending.till ? (pending.dir > 0 ? 't' : 'T') : pending.dir > 0 ? 'f' : 'F';
    if (pending.kind === 'replace') return 'r';
    if (pending.kind === 'mark') return 'm';
    if (pending.kind === 'jumpMark') return pending.linewise ? "'" : '`';
    return '';
  }

  isSelected(line: number, col: number): boolean {
    if (this.mode !== 'visual' && this.mode !== 'visual-line') return false;
    const a = this.anchor ?? this.cursor;
    const b = this.cursor;
    if (this.mode === 'visual-line') return line >= Math.min(a.line, b.line) && line <= Math.max(a.line, b.line);
    const from = before(a, b) ? a : b;
    const to = before(a, b) ? b : a;
    if (line < from.line || line > to.line) return false;
    if (line === from.line && col < from.col) return false;
    if (line === to.line && col > to.col) return false;
    return true;
  }

  handle(key: string): boolean {
    if (this.mode === 'insert') return insertKey(this, key);
    if (this.mode === 'search') return searchKey(this, key);
    if (this.mode === 'command') return commandKey(this, key);
    if (this.mode === 'visual' || this.mode === 'visual-line') return visualKey(this, key);
    return normalKey(this, key);
  }

  moveTo(pos: Pos, wantedCol = pos.col): void {
    // Visual mode can sit on the line's end, after the last character
    this.cursor = this.mode === 'normal' ? this.normalizeNormal(pos) : this.normalizeInsert(pos);
    this.wantedCol = wantedCol;
    this.aimed = true;
  }

  takeCount(): number {
    const count = this.count;
    this.count = 0;
    return count;
  }

  normalizeNormal(pos: Pos): Pos {
    const line = Math.max(0, Math.min(this.lines.length - 1, pos.line));
    const col = Math.max(0, Math.min(Math.max(0, this.lines[line].length - 1), pos.col));
    return { line, col };
  }

  normalizeInsert(pos: Pos): Pos {
    const line = Math.max(0, Math.min(this.lines.length - 1, pos.line));
    const col = Math.max(0, Math.min(this.lines[line].length, pos.col));
    return { line, col };
  }
}
