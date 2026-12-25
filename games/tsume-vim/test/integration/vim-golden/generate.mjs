// Writes what the real Vim 9.1 does for a part of the sequences to cases.json, which vim-golden.test.ts reads.
// Usage: node games/tsume-vim/test/integration/vim-golden/generate.mjs   (needs `vim` on PATH; CI has none)
import { writeFileSync } from 'node:fs';
import { BUFFERS, casesOf, FAMILIES, isKnownDifference, MARKS } from './sequences.mjs';
import { runVim } from './vim.mjs';

// how many of the cursor positions each key sequence is tried from
const STARTS_PER_SEQUENCE = 2;

// Spreads the picks over the buffers and their positions, always the same ones.
function sample(cases) {
  const bySequence = Map.groupBy(cases, c => c.text);
  return [...bySequence.values()].flatMap((list, i) => {
    if (list.length <= STARTS_PER_SEQUENCE) return list;
    const step = Math.floor(list.length / STARTS_PER_SEQUENCE);
    return Array.from({ length: STARTS_PER_SEQUENCE }, (_, n) => list[(i * 7 + n * step) % list.length]);
  });
}

const lines = [];
for (const family of Object.keys(FAMILIES)) {
  if (family === 'random') continue;
  const cases = sample(casesOf(family).filter(c => !isKnownDifference(c)));
  runVim(cases).forEach((vim, i) => {
    const { text, start, buffer } = cases[i];
    const reg = vim.type === 'V' ? vim.reg : [vim.reg];
    lines.push(JSON.stringify([family, buffer, start, text, vim.lines, vim.cursor, reg]));
  });
}
const buffers = BUFFERS.map((b, i) => JSON.stringify({ lines: b, mark: MARKS[i] })).join(',\n');
writeFileSync(
  new URL('./cases.json', import.meta.url),
  `{"buffers": [\n${buffers}\n],\n"cases": [\n${lines.join(',\n')}\n]}\n`,
);
console.log(`wrote ${lines.length} cases`);
