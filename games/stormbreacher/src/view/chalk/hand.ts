// Handwriting: whose hand it is, and a name written in it. Everything comes out of the name, so a man always writes
// the same way.
import { createRng, type Rng } from '@engine/core/index.ts';
import { HALF_VOICED, KANA_STROKES, LATIN_STROKES, SMALL_KANA, VOICED } from '../../data/penStrokes.ts';

export type Point = readonly [number, number];
export interface Hand {
  size: number; // height of a letter (m)
  wide: number; // width of a letter to its height
  slant: number; // leans: + to the right
  tilt: number; // of the whole line (rad)
  climb: number; // each letter stands this much higher than the one before (of its height)
  grow: number; // each letter is this much bigger
  gap: number; // between letters (of their height)
  shake: number; // how far a point misses its place (of the height)
  press: number; // 0..1: how much chalk stays on
  thick: number; // of the line (m)
  round: number; // 0: corners stay sharp, 1: they are cut
  rubbed: boolean; // wiped it off once and wrote it again
}
export interface Written {
  strokes: Point[][]; // in metres around the middle of the ink, y downwards
  w: number; // the box around the ink
  h: number;
  base: number; // from the middle of the ink down to the line it stands on
}
const STEP = 0.07; // between the points of a curve (of a letter's height)
const SMALL = 0.64;

export function seedOf(text: string): number {
  let hash = 0x811c9dc5;
  for (const letter of text) hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return (hash ^ (hash >>> 13)) >>> 0;
}

export function handOf(name: string): Hand {
  const rng = createRng(seedOf(name));
  return {
    size: rng.rand(0.36, 0.54),
    wide: rng.rand(0.72, 1.12),
    slant: rng.rand(-0.2, 0.34),
    tilt: rng.rand(-0.13, 0.13),
    climb: rng.rand(-0.05, 0.07),
    grow: rng.rand(-0.07, 0.05),
    gap: rng.rand(0.1, 0.24),
    shake: rng.rand(0.012, 0.04),
    press: rng.rand(0.62, 1),
    thick: rng.rand(0.024, 0.042),
    round: rng.next() < 0.4 ? rng.rand(0.5, 1) : 0,
    rubbed: rng.next() < 0.16,
  };
}
// One man wrote all of these, upright and even, taking his time.
export const SERGEANT: Hand = {
  size: 0.2,
  wide: 0.86,
  slant: 0.1,
  tilt: 0,
  climb: 0,
  grow: 0,
  gap: 0.16,
  shake: 0.012,
  press: 0.88,
  thick: 0.017,
  round: 0,
  rubbed: false,
};

interface Knot {
  x: number;
  y: number;
  sharp: boolean;
}
const readStrokes = (text: string): Knot[][] =>
  text
    .split('|')
    .map(stroke =>
      stroke
        .split(' ')
        .map(p => ({ x: Number(p.slice(0, 2)) / 100, y: Number(p.slice(2, 4)) / 100, sharp: p.endsWith('!') })),
    );

function letterStrokes(letter: string): Knot[][] {
  const drawn = LATIN_STROKES[letter] ?? KANA_STROKES[letter];
  if (drawn) return readStrokes(drawn);
  const code = letter.codePointAt(0) ?? 0;
  if (SMALL_KANA.has(code))
    return readStrokes(KANA_STROKES[String.fromCodePoint(code + 1)]).map(s =>
      s.map(p => ({ ...p, x: p.x * SMALL, y: 0.95 - (0.95 - p.y) * SMALL })),
    );
  const [base, mark] = letter.normalize('NFD');
  if (mark && KANA_STROKES[base]) {
    const ticks = mark.codePointAt(0) === 0x3099; // the combining voiced mark
    return [...readStrokes(KANA_STROKES[base]), ...readStrokes(ticks ? VOICED : HALF_VOICED)];
  }
  throw new Error(`nobody knows how to write "${letter}"`);
}

// a curve through the knots; it turns at once at a sharp one
function curve(knots: readonly Knot[], step: number): Point[] {
  const out: Point[] = [[knots[0].x, knots[0].y]];
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b] = [knots[i], knots[i + 1]];
    const before = a.sharp || !i ? a : knots[i - 1];
    const after = b.sharp || i + 2 >= knots.length ? b : knots[i + 2];
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    const at = (u: number, p0: number, p1: number, p2: number, p3: number): number =>
      0.5 *
      (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
    for (let j = 1; j <= n; j++)
      out.push([at(j / n, before.x, a.x, b.x, after.x), at(j / n, before.y, a.y, b.y, after.y)]);
  }
  return out;
}
function shaken(knots: readonly Knot[], hand: Hand, rng: Rng): Knot[] {
  return knots.map((p, i) => {
    const end = i === knots.length - 1 ? 1.6 : 1; // it runs on a little, or stops short
    const off = hand.shake * end;
    return {
      x: p.x + rng.rand(-off, off),
      y: p.y + rng.rand(-off, off),
      sharp: p.sharp && rng.next() >= hand.round,
    };
  });
}
export function writeName(name: string, hand: Hand): Written {
  const rng = createRng(seedOf(name) ^ 0x51ab);
  const strokes: Point[][] = [];
  let x = 0;
  let size = 1;
  [...name].forEach((letter, i) => {
    const knots = letterStrokes(letter).map(s => shaken(s, hand, rng));
    const from = Math.min(...knots.flat().map(p => p.x));
    const to = Math.max(...knots.flat().map(p => p.x));
    const own = size * rng.rand(1 - hand.shake * 2, 1 + hand.shake * 2);
    const up = hand.climb * i + rng.rand(-1, 1) * hand.shake;
    const place = (p: Knot): Knot => {
      const y = (p.y - 0.95) * own - up;
      return { ...p, x: x + (p.x - from) * own * hand.wide - y * hand.slant, y };
    };
    for (const stroke of knots) strokes.push(curve(stroke.map(place), STEP));
    x += (to - from) * own * hand.wide + hand.gap * own;
    size *= 1 + hand.grow;
  });
  return centred(strokes, hand);
}
function centred(strokes: readonly Point[][], hand: Hand): Written {
  const [cos, sin] = [Math.cos(hand.tilt) * hand.size, Math.sin(hand.tilt) * hand.size];
  const turned = strokes.map(s => s.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos]));
  const all = turned.flat();
  const [xs, ys] = [all.map(p => p[0]), all.map(p => p[1])];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  return {
    strokes: turned.map(s => s.map(([x, y]): Point => [x - cx, y - cy])),
    w: right - left + hand.thick,
    h: bottom - top + hand.thick,
    base: -cy,
  };
}
