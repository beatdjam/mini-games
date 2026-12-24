// Runs key sequences in the real Vim, many cases in one process. Needs `vim` on PATH (CI has none).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SPECIAL = {
  Escape: 'Esc',
  Enter: 'CR',
  Backspace: 'BS',
  Delete: 'Del',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Home: 'Home',
  End: 'End',
  'C-r': 'C-r',
  'C-a': 'C-a',
  'C-x': 'C-x',
};

// The options that match the game: two-space indent, Backspace over everything, and decimal numbers with leading
// zeros (the last two are the values of Vim's own defaults.vim).
const SCRIPT = `
set nocp lazyredraw sw=2 et bs=indent,eol,start nf=bin,hex hidden ww=b,s
let s:out = []
for s:case in readfile(s:dir .. '/in.jsonl')
  let s:c = json_decode(s:case)
  enew!
  setlocal bufhidden=wipe
  for s:r in ['"', 'a', 'b', '-', '0', '1']
    call setreg(s:r, '', 'c')
  endfor
  call setcharsearch({'char': ''})
  let @/ = ''
  set ul=-1
  call setline(1, s:c.lines)
  exe "normal! a \\<BS>\\<Esc>"
  set ul=1000
  if has_key(s:c, 'mark')
    call setpos("'m", [0, s:c.mark[0] + 1, s:c.mark[1] + 1, 0])
  endif
  call cursor(s:c.start[0] + 1, s:c.start[1] + 1)
  normal! m'
  silent! call feedkeys(eval('"' .. s:c.keys .. '"'), 'tx')
  exe "normal! \\<Esc>"
  call add(s:out, json_encode({'lines': getline(1, '$'), 'cursor': [line('.') - 1, col('.') - 1], 'reg': getreg('"'), 'type': getregtype('"') ==# 'V' ? 'V' : 'v'}))
endfor
call writefile(s:out, s:dir .. '/out.jsonl')
qa!
`;

const escapeKey = key => (SPECIAL[key] ? `\\<${SPECIAL[key]}>` : key.replace(/[\\"]/g, '\\$&'));

// cases: { lines, start: [line, col], keys: string[], mark?: [line, col] } (mark is where mark m is set).
// Each result is { lines, cursor: [line, col], reg, type }: the buffer, and the unnamed register with its type (v / V).
export function runVim(cases) {
  const dir = mkdtempSync(join(tmpdir(), 'vim-golden-'));
  try {
    const input = cases.map(c => JSON.stringify({ ...c, keys: c.keys.map(escapeKey).join('') }));
    writeFileSync(join(dir, 'in.jsonl'), input.join('\n') + '\n');
    writeFileSync(join(dir, 's.vim'), `let s:dir = '${dir}'\n${SCRIPT}`);
    spawnSync('vim', ['-Nu', 'NONE', '-i', 'NONE', '-n', '--not-a-term', '-T', 'dumb', '-S', join(dir, 's.vim')], {
      stdio: 'ignore',
    });
    const results = readFileSync(join(dir, 'out.jsonl'), 'utf8')
      .trimEnd()
      .split('\n')
      .map(line => JSON.parse(line));
    if (results.length !== cases.length) throw new Error(`Vim returned ${results.length} of ${cases.length} results`);
    return results;
  } finally {
    rmSync(dir, { recursive: true });
  }
}
