// Literal (non-regex) search: the / and ? prompt, n/N, * and #, and the pattern scan they share.
import type { Pos } from '../../data/types.ts';
import { charClass, offsetOf, posAt, wordAt } from './text.ts';
import type { EditorHost } from './context.ts';
import type { Operator, Search } from './types.ts';
import { withJump } from './motion.ts';
import { applyOperator } from './operator.ts';

export function startSearch(host: EditorHost, key: '/' | '?', count: number, op: Operator | null = null): void {
  host.searchReturn = host.mode;
  host.searchCount = count;
  host.searchOperator = op;
  host.searchText = '';
  host.searchDirection = key === '/' ? 1 : -1;
  host.mode = 'search';
}

export function searchKey(host: EditorHost, key: string): boolean {
  if (key === 'Escape' || (key === 'Backspace' && host.searchText === '')) {
    host.mode = host.searchReturn;
    return true;
  }
  if (key === 'Enter') {
    host.mode = host.searchReturn;
    runSearch(host);
    host.searchText = '';
    return true;
  }
  if (key === 'Backspace') {
    host.searchText = host.searchText.slice(0, -1);
    return true;
  }
  if (key.length !== 1) return false;
  host.searchText += key;
  return true;
}

// An empty pattern looks for the last one again, in the direction just typed.
function runSearch(host: EditorHost): void {
  const last = host.lastSearch;
  const pattern = host.searchText || last?.pattern;
  if (!pattern) return;
  const wholeWord = !host.searchText && last?.wholeWord === true;
  host.lastSearch = { pattern, dir: host.searchDirection, wholeWord };
  const to = findNth(host, host.lastSearch, host.searchDirection, host.searchCount, host.cursor);
  if (!to) return;
  const op = host.searchOperator;
  withJump(host, () => {
    if (op) applyOperator(host, op, { to, inclusive: false, linewise: false });
    else host.moveTo(to);
  });
}

// Where `n` or `N` goes, or null when nothing matches.
export function repeatSearch(host: EditorHost, key: 'n' | 'N', count: number): Pos | null {
  const last = host.lastSearch;
  if (!last) return null;
  return findNth(host, last, key === 'n' ? last.dir : last.dir === 1 ? -1 : 1, count, host.cursor);
}

// Where `*` or `#` goes. The word becomes the last search.
export function searchWord(host: EditorHost, key: '*' | '#', count: number): Pos | null {
  const word = wordAt(host.lines, host.cursor);
  if (!word) return null;
  const dir = key === '*' ? 1 : -1;
  host.lastSearch = { pattern: word.text, dir, wholeWord: word.keyword };
  return findNth(host, host.lastSearch, dir, count, { line: host.cursor.line, col: word.col });
}

function findNth(host: EditorHost, search: Search, dir: 1 | -1, count: number, start: Pos): Pos | null {
  const { text } = host;
  let at = offsetOf(host.lines, start);
  for (let i = 0; i < count; i++) {
    at = findFrom(text, search, dir, at);
    if (at < 0) return null;
  }
  return posAt(host.lines, at);
}

// The next match after (or before) `from`, wrapping at the ends, or -1.
function findFrom(text: string, search: Search, dir: 1 | -1, from: number): number {
  const { pattern, wholeWord } = search;
  const isWord = (at: number): boolean => charClass(text[at] ?? '', false) === 1;
  const fits = (at: number): boolean => !wholeWord || (!isWord(at - 1) && !isWord(at + pattern.length));
  for (let step = 1; step <= text.length; step++) {
    const at = (from + dir * step + text.length) % text.length;
    if (text.startsWith(pattern, at) && fits(at)) return at;
  }
  return -1;
}
