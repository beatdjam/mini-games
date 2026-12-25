// The unnamed register plus named a-z / A-Z registers. The name chosen with `"` applies to the next
// yank/delete/put; an unused name is dropped after that command.
import type { Register } from './types.ts';

export class Registers {
  unnamed: Register | null = null;
  private named: Record<string, Register> = {};
  private active: string | null = null;
  private fresh = false;

  get selected(): string | null {
    return this.active;
  }

  select(name: string | null): void {
    this.active = name;
    this.fresh = name !== null;
  }

  // Called after every key: the key that selected a name is kept; an unused name is dropped after the command.
  finishKey(canDrop: boolean): void {
    if (this.fresh) {
      this.fresh = false;
    } else if (canDrop) {
      this.active = null;
    }
  }

  // `deleted` text keeps the unnamed register to itself when it has whole lines, even when it is appended to a name.
  store(text: string, linewise: boolean, deleted = false): void {
    const name = this.active;
    this.active = null;
    this.unnamed = { text, linewise };
    if (!name || name === '"') return;
    const key = name.toLowerCase();
    const previous = name === key ? undefined : this.named[key];
    // appending lines to characters, or the other way round, makes the whole register linewise
    if (previous) {
      const lines = linewise || previous.linewise;
      this.named[key] = { text: previous.text + (lines ? '\n' : '') + text, linewise: lines };
      if (!deleted || !(linewise || text.includes('\n'))) this.unnamed = this.named[key];
    } else this.named[key] = this.unnamed;
  }

  // The selected register (or the unnamed one); null when nothing was put in it.
  read(): Register | null {
    const name = this.active;
    this.active = null;
    return !name || name === '"' ? this.unnamed : (this.named[name.toLowerCase()] ?? null);
  }
}
