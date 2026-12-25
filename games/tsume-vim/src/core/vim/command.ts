// The `:` command line: line-number jumps and literal :s / :%s replacement.
import { firstNonBlank, replaceAll, replaceFirst } from './text.ts';
import type { EditorHost } from './context.ts';
import { toLine, withJump } from './motion.ts';
import { pushUndo } from './undo.ts';

export function commandKey(host: EditorHost, key: string): boolean {
  if (key === 'Escape' || (key === 'Backspace' && host.commandText === '')) {
    host.mode = 'normal';
    return true;
  }
  if (key === 'Enter') {
    runCommand(host, host.commandText.trim());
    host.mode = 'normal';
    host.commandText = '';
    return true;
  }
  if (key === 'Backspace') {
    host.commandText = host.commandText.slice(0, -1);
    return true;
  }
  if (key.length !== 1) return false;
  host.commandText += key;
  return true;
}

// :N and :$ jump to a line; :s/old/new/[g] and :%s/old/new/g replace literal text. The last / may be left out.
function runCommand(host: EditorHost, command: string): void {
  const last = host.lines.length - 1;
  if (/^(\d+|\$)$/.test(command)) {
    const line = command === '$' ? last : Math.max(0, Math.min(last, Number(command) - 1));
    withJump(host, () => host.moveTo(toLine(host, line).to));
    return;
  }
  const sub = /^(%?)s\/([^/]+)\/([^/]*)(?:\/(g?))?$/.exec(command);
  if (!sub) return;
  const [, whole, old, replacement, flag] = sub;
  const replace = flag === 'g' ? replaceAll : replaceFirst;
  const from = whole ? 0 : host.cursor.line;
  const to = whole ? last : host.cursor.line;
  const hits = host.lines.map((_, line) => line).filter(n => n >= from && n <= to && host.lines[n].includes(old));
  if (!hits.length) return;
  // undo goes to the start of the first line that changed
  pushUndo(host, { line: hits[0], col: 0 }, hits[0]);
  for (const line of hits) host.lines[line] = replace(host.lines[line], old, replacement);
  const line = hits[hits.length - 1];
  host.cursor = { line, col: firstNonBlank(host.lines, line) };
}
