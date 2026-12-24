// The key sequences compare.mjs tries, by family, and the buffers and starting cursors they run on.
export const BUFFERS = [
  ['foo (bar) baz', '  qux "x y" end', '', 'one {two} three', 'last line 42'],
  ['if (a[0] < f(x, y)) {', '  s = \'it\' + "q";  ', '  ', '}', '', '', 'a.b-c  d_e'],
  ['  lead', 'x', 'tail  ', '', 'foo foo.foo', '-7 0x0f 009'],
  ['single, line; here'],
  ['', 'a', ''],
];
// where mark m stands in each buffer
export const MARKS = [
  [3, 6],
  [1, 4],
  [4, 5],
  [0, 9],
  [1, 0],
];

// "3dfa" -> ['3', 'd', 'f', 'a']; <Esc> and the like name one key
const NAMES = { Esc: 'Escape', CR: 'Enter', BS: 'Backspace', Del: 'Delete' };
export const keysOf = text =>
  text
    .split(/(<(?:Esc|CR|BS|Del|C-[arx]|Arrow[A-Z][a-z]+|Home|End)>)/)
    .flatMap(part => (/^<.+>$/.test(part) ? [NAMES[part.slice(1, -1)] ?? part.slice(1, -1)] : [...part]));

const cross = (...lists) => lists.reduce((all, list) => all.flatMap(a => list.map(b => a + b)), ['']);
const COUNTS = ['', '2', '3'];

const PLAIN = ['h', 'j', 'k', 'l', '0', '^', '$', 'w', 'b', 'e', 'W', 'B', 'E', 'gg', 'G', '+', '-', '_', '{', '}'];
const MOTIONS = [
  ...cross(
    COUNTS,
    PLAIN.filter(m => m !== '0'),
  ),
  '0',
  ...cross(COUNTS, ['%', '|', 'g_', 'ge', 'gE', '<CR>', 'fo', 'Fo', 'to', 'To', 'f ', 't ', 'F ', 'T ', 'H', 'M', 'L']),
  ...['fo;', 'fo,', 'to;', 'to,', 'Fo;', 'Fo,', 'To;', 'To,', 'to2;', 'fo2;'],
  ...['/o<CR>', '?o<CR>', '/o<CR>n', '/o<CR>N', '?o<CR>n', '?o<CR>N', '/o<CR>2n', '*', '#', '2*', '*n', '#n', '#N'],
  ...["'m", '`m', "'m''", 'G``', "G''", '50%'],
];
const OP_MOTIONS = MOTIONS.filter(m => !/[;,nN]$/.test(m) && !/^('m''|G``|G'')$/.test(m));
const FINDS = ['fo', 'to', 'Fo', 'To'];
const OBJECTS = cross(['i', 'a'], ['w', 'W', '"', "'", '(', ')', 'b', '{', 'B', '[', ']', '<', '>']);
const VISUAL_OPS = ['p', 'P', 'r#', '~', 'J', '>', '<', 'y', 'd', 'c#<Esc>', 'x', 'X', 'D', 'C#<Esc>', 'S#<Esc>', 'Y'];
const CHANGES = [
  ...cross(COUNTS, ['x', 'X', '~', 'J', 'r#', 'D', 'dd', '>>', '<<', '<C-a>', '<C-x>', 'dw', 'db', 'dj', 'daw', 'diw']),
  ...cross(COUNTS, [
    'C#<Esc>',
    's#<Esc>',
    'S#<Esc>',
    'cc#<Esc>',
    'cw#<Esc>',
    'i#<Esc>',
    'a#<Esc>',
    'I#<Esc>',
    'A#<Esc>',
  ]),
  ...cross(COUNTS, ['o#<Esc>', 'O#<Esc>', 'ia<CR>b<Esc>', 'oa<CR>b<Esc>']),
  ...['ddp', 'ddP', 'yyp', 'yyP', 'yyjp', 'yiwp', 'yiwP', 'ywP', 'y$p', 'yjp', 'yjP', 'xp', 'dwP', 'yy2p', 'yiw2p'],
  ...['i<Esc>', 'a<Esc>', 'o<Esc>', 'cw<Esc>', 'ab<BS>c<Esc>', 'i<BS>#<Esc>', 'vd', 'vld', 'Vd', 'Vjd', 'vj>', 'v~'],
  ...['d/o<CR>', 'dfo', 'dto', 'd%', 'd}', 'd{', 'ci"#<Esc>', 'ci(#<Esc>', 'da(', 'v$d', 'viwd', 'vawd', '>j', 'yyVp'],
  ...[':s/o/0/<CR>', ':%s/o/0/g<CR>', ':s/o/0<CR>', ':2<CR>x', ':$<CR>x'],
];

export const FAMILIES = {
  move: MOTIONS,
  delete: [...cross(['d', '2d'], OP_MOTIONS), 'd2w', '2d2w', 'd0', 'dd', '2dd'],
  change: [...cross(['c'], OP_MOTIONS, ['#<Esc>']), 'cc#<Esc>', '2cc#<Esc>'],
  yank: [...cross(['y'], OP_MOTIONS), 'yy', '2yy', 'Y', '2Y'],
  shift: [...cross(['>', '<'], OP_MOTIONS), '>>', '2<<'],
  opfind: cross(FINDS, ['d', 'c', 'y'], [';', ',', '2;']).map(k => (k.includes('c') ? `${k}#<Esc>` : k)),
  opsearch: cross(['/o<CR>', '?o<CR>', '*'], ['dn', 'dN', 'yn', 'd2n']),
  object: cross(COUNTS, ['d', 'y', 'c'], OBJECTS).map(k => (k.includes('c') ? `${k}#<Esc>` : k)),
  vmove: cross(['v', 'V'], MOTIONS, ['d']),
  vmode: cross(['vjV', 'Vjv', 'vjo', 'vlolo', 'vwow', 'v<Esc>', 'vv', 'VV'], ['d', 'y']),
  vobject: [
    ...cross(['v'], OBJECTS, ['d']),
    ...cross(['vi(', 'viw', 'va"', 'v2', 'vl', 'V'], ['i(', 'iw', 'aw', 'i"'], ['d']),
  ],
  vop: cross(['yiw', 'yy'], ['v', 'vl', 'vj', 'vk', 'vb', 'v$', 'V', 'Vj', 'Vk', 'v2j'], VISUAL_OPS),
  vcount: cross(['v', 'V', 'vj'], ['2>', '3J', '2p', '2~'], ['']).map(k => `yiw${k}`),
  change1: CHANGES,
  undo: cross(CHANGES, ['u', 'u<C-r>', 'wxuu', 'wx2u<C-r>']),
  dot: cross(CHANGES, ['.', 'w.', 'j.', 'j2.', '.u', 'j0..']),
  register: [
    ...['"ayw"bdd"aP', '"ayy"Ayyj"ap', '"ayw"AyyP"ap', '"ayyw"Aywj"ap', '"adw"ap', '"ayiwj""P', '"axx"aP', '2"adw"aP'],
    ...['"a2dw"aP', '"ayyddp"aP', '"ayiwV"ap', '"ayiwv"ap"aP', '"add"ap.', '"ayy"byw"bP"ap', 'yiwxP', 'yiw"axP', '"bp'],
    ...['"ayyjdd"ap', '"add"Add"ap', '"ayiwcw<Esc>"ap', '"acw#<Esc>"ap', '"aD"ap', '"aJ', '"a~', 'dwu"ap', 'yyvd"ap'],
  ],
  mark: cross(CHANGES, ["'mx", '`mx', "u'mx", "G''x", 'G``x']),
  insert: [
    ...['i<Del><Esc>', 'A<Del><Esc>', 'i<BS><BS><Esc>', 'I<BS><Esc>', 'i<ArrowLeft>#<Esc>', 'i<ArrowRight>#<Esc>'],
    ...['i<ArrowUp>#<Esc>', 'i<ArrowDown>#<Esc>', 'i<Home>#<Esc>', 'i<End>#<Esc>', '2iab<CR><Esc>', '2A<CR>x<Esc>'],
    ...[
      'a<CR><Esc>',
      'cw<CR><Esc>',
      '2oab<Esc>',
      '2O<Esc>',
      'ox<Esc>u',
      '2cwx<Esc>',
      '3sab<Esc>',
      '2ix<ArrowLeft>y<Esc>',
    ],
  ],
};

// Random sequences of whole commands, always the same for one seed.
function randomSequences(count, seed) {
  let state = seed;
  const next = n => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >> 8) % n;
  };
  const pick = list => list[next(list.length)];
  const command = () => {
    const kind = next(10);
    if (kind < 4) return pick(MOTIONS);
    if (kind < 7) return pick(CHANGES);
    if (kind < 8) return pick(FAMILIES.vop);
    return pick(['u', '<C-r>', 'p', 'P', 'yy', 'yw', 'yiw', '2p', 'ma', '`a', "'a", ';', ',', 'n', 'N']);
  };
  return Array.from(
    { length: count },
    () =>
      pick(CHANGES) +
      pick(['fo', 'to', 'Fa']) +
      '/o<CR>' +
      command() +
      command() +
      command() +
      pick(['', '.', 'u', 'p']),
  );
}
FAMILIES.random = randomSequences(6000, 7);

function starts(lines) {
  return lines.flatMap((line, row) => Array.from({ length: Math.max(1, line.length) }, (_, col) => [row, col]));
}

// Where the comparison and the game knowingly differ:
// - Vim's `.` after `v$` overflows a column number and selects towards the start of the line.
// - Vim tells a buffer with no lines from one with an empty line; the game always has a line. It matters once the
//   only line is deleted.
// - A `.` that fails leaves its typed text to run as commands, but only because the keys are fed under :silent!.
// - `.` types a Backspace again that had nothing to delete.
export function isKnownDifference({ lines, text }) {
  if (!/\./.test(text)) return lines.length === 1 && /dd|[vV].*d|yyVp/.test(text) && text.length > 4;
  return lines.length === 1 || /^(v\$|i<BS>|[23]?(cc|[CS])#|ci|V|v[li]|yyV|3J)/.test(text) || text.endsWith('.u');
}

// Every sequence of a family from every cursor position of every buffer (one position each for the random ones).
export function casesOf(family) {
  return BUFFERS.flatMap((lines, b) => {
    const all = starts(lines);
    return FAMILIES[family].flatMap((text, i) => {
      const at = family === 'random' ? [all[i % all.length]] : all;
      return at.map(start => ({ lines, buffer: b, start, marks: { m: MARKS[b] }, text, keys: keysOf(text) }));
    });
  });
}
