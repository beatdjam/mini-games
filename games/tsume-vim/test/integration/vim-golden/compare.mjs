// Compares the engine with the real Vim over a near-exhaustive set of key sequences and prints where they differ.
// Usage: node games/tsume-vim/test/integration/vim-golden/compare.mjs [family] [examples per key sequence shape]
// Needs `vim` on PATH. It is a tool for looking, not a test: vim-golden.test.ts holds the part that runs in the CI.
import { EditorCore } from '../../../src/core/vim/core.ts';
import { casesOf, FAMILIES } from './sequences.mjs';
import { runVim } from './vim.mjs';

function runEngine(c) {
  const core = new EditorCore(
    c.lines,
    { line: c.start[0], col: c.start[1] },
    { m: { line: c.marks.m[0], col: c.marks.m[1] } },
  );
  core.lastJump = { ...core.cursor };
  core.registers.unnamed = { text: '', linewise: false };
  let unhandled = null;
  for (const key of c.keys) if (!core.feed(key)) unhandled ??= key;
  if (core.mode !== 'normal' || core.pending) core.feed('Escape');
  const reg = core.registers.unnamed;
  return {
    lines: core.lines,
    cursor: [core.cursor.line, core.cursor.col],
    reg: reg.text + (reg.linewise ? '\n' : ''),
    type: reg.linewise ? 'V' : 'v',
    unhandled,
    nothingToRepeat: c.keys.includes('.') && !core.lastChange,
  };
}

const [only, examples = '1'] = process.argv.slice(2);
let total = 0;
for (const family of Object.keys(FAMILIES)) {
  if (only && only !== 'all' && only !== family) continue;
  const cases = casesOf(family);
  const results = runVim(cases);
  const kinds = { unhandled: new Map(), text: new Map(), cursor: new Map(), register: new Map() };
  results.forEach((vim, i) => {
    const c = cases[i];
    const ours = runEngine(c);
    // with nothing to repeat yet, Vim repeats the setup of the buffer
    if (ours.nothingToRepeat) return;
    let kind = null;
    if (JSON.stringify(ours.lines) !== JSON.stringify(vim.lines)) kind = 'text';
    else if (ours.cursor.join() !== vim.cursor.join()) kind = 'cursor';
    else if (ours.reg !== vim.reg || (vim.reg !== '' && ours.type !== vim.type)) kind = 'register';
    if (kind && ours.unhandled) kind = 'unhandled';
    if (!kind) return;
    if (!kinds[kind].has(c.text)) kinds[kind].set(c.text, []);
    kinds[kind].get(c.text).push({ c, ours, vim });
  });
  total += cases.length;
  const size = map => [...map.values()].reduce((n, list) => n + list.length, 0);
  const counts = Object.entries(kinds).map(([kind, map]) => `${kind} ${size(map)}`);
  console.log(`== ${family}: ${cases.length} cases, differ: ${counts.join(', ')}`);
  for (const [kind, map] of Object.entries(kinds)) {
    for (const [text, list] of map) {
      for (const { c, ours, vim } of list.slice(0, Number(examples))) {
        const show = r => `${JSON.stringify(kind === 'register' ? [r.reg, r.type] : r.lines)} @${r.cursor}`;
        console.log(`  ${kind} ${text} x${list.length}  from ${JSON.stringify(c.lines)} @${c.start}`);
        console.log(`    engine ${show(ours)}\n    vim    ${show(vim)}`);
      }
    }
  }
}
console.log(`total ${total} cases`);
