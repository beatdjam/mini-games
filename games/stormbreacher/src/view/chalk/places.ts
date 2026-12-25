// Where each name goes on the front of the open shield, taken as one flat face: x from its middle to the viewer's
// right, y up from its lower edge (m). The men write wherever there is room; the sergeant keeps to a list at the edge.
import { createRng, type Rng } from '@engine/core/index.ts';
import { clamp, lerp } from '../../logic/math.ts';
import { type Hand, handOf, seedOf, SERGEANT, type Written, writeName } from './hand.ts';

export interface Area {
  panel: number; // -1 the wing on the viewer's left, 0 the middle plate, 1 the other wing
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface ChalkName {
  text: string;
  hand: Hand;
  ink: Written;
  area: Area;
  x: number; // the middle of its ink
  y: number;
  from: number; // 0..1: when the chalk starts and ends, of the whole writing
  to: number;
}
// Free of the orange stripe, the slot, the bolts and the hinges, and above the lower edge of the last picture. The armour
// has a gap between its upper and its lower plate, so a panel has an area on each.
const both = (panel: number, x0: number, x1: number, top: number): readonly Area[] => [
  { panel, x0, x1, y0: 2.8, y1: top },
  { panel, x0, x1, y0: 0.86, y1: 2.63 },
];
const FAR_LEFT = both(-1, -2.64, -1.35, 4);
const LEFT = both(0, -0.96, -0.25, 3.44);
const RIGHT = both(0, 0.25, 0.96, 3.44);
const FAR_RIGHT = both(1, 1.35, 2.64, 4);
export const AREAS: readonly Area[] = [...FAR_LEFT, ...LEFT, ...RIGHT, ...FAR_RIGHT];

const LINE = 0.24; // between two names of the list (m)
const LINE_MIN = 0.22; // a longer list starts another column first
const COLUMN = 0.61; // m
const BETWEEN = 0.05; // the least room between two names (m)
const ASIDE = 0.14; // the men keep this far from the list (m)
const TRIES = 90; // places a man looks at before he writes
const SMALLER = 0.94; // when they do not all fit
const SQUEEZE = 0.68; // he writes this much smaller at most, to get into a narrow place
const LISTED = 0.5; // the time the sergeant takes for a name, to a man writing his own

type Column = readonly Area[]; // from the top down
const COLUMNS: readonly Column[] = [
  FAR_RIGHT.map(a => ({ ...a, x0: a.x1 - COLUMN })),
  FAR_RIGHT.map(a => ({ ...a, x1: a.x0 + COLUMN })),
  RIGHT.map(a => ({ ...a, x1: a.x0 + COLUMN })),
];
interface List {
  names: ChalkName[];
  free: readonly Area[]; // what it leaves to the men
}
interface Row {
  area: Area;
  n: number; // from the top of the area
}
const rowsOf = (column: Column, line: number): Row[] =>
  column.flatMap(area =>
    Array.from({ length: Math.floor((area.y1 - area.y0) / line + 1e-6) }, (_, n): Row => ({ area, n })),
  );

function sergeantsList(fallen: readonly string[]): List {
  if (!fallen.length) return { names: [], free: AREAS };
  const room = (n: number, line: number): number => COLUMNS.slice(0, n).flatMap(c => rowsOf(c, line)).length;
  let n = 1;
  while (n < COLUMNS.length && room(n, LINE_MIN) < fallen.length) n++;
  let line = LINE;
  while (room(n, line) < fallen.length) line *= 0.99;
  // read from the left, so the column nearest the middle comes first; they are about as long as each other
  const columns = COLUMNS.slice(0, n)
    .reverse()
    .map(c => rowsOf(c, line));
  const names: ChalkName[] = [];
  columns.forEach((rows, i) => {
    const left = fallen.length - names.length;
    const later = columns.slice(i + 1).flat().length;
    const share = Math.max(left - later, Math.min(rows.length, Math.ceil(left / (n - i))));
    for (const row of rows.slice(0, share)) names.push(listed(fallen[names.length], row, line));
  });
  // a short list leaves the rest of its wing
  const beside = FAR_RIGHT.map(a => ({ ...a, x1: a.x1 - COLUMN - ASIDE }));
  return { names, free: [...FAR_LEFT, ...LEFT, ...(n < 3 ? RIGHT : []), ...(n === 1 ? beside : [])] };
}
function listed(text: string, { area, n }: Row, line: number): ChalkName {
  let hand: Hand = { ...SERGEANT, size: Math.min(SERGEANT.size, line * 0.8) };
  let ink = writeName(text, hand);
  const width = area.x1 - area.x0;
  // a long name is written closer
  while (ink.w > width) {
    hand = { ...hand, wide: hand.wide * 0.95, gap: hand.gap * 0.95 };
    ink = writeName(text, hand);
  }
  const y = area.y1 - (n + 0.92) * line + ink.base; // they all stand on their lines
  return { text, hand, ink, area, x: area.x0 + ink.w / 2, y, from: 0, to: 0 };
}

const apart = (a: ChalkName, b: ChalkName): number =>
  Math.max(Math.abs(a.x - b.x) - (a.ink.w + b.ink.w) / 2, Math.abs(a.y - b.y) - (a.ink.h + b.ink.h) / 2);

const sizeOf = (a: Area): number => (a.x1 - a.x0) * (a.y1 - a.y0);
interface Fit {
  area: Area;
  hand: Hand;
  ink: Written;
}
const scaled = (hand: Hand, by: number): Hand => ({ ...hand, size: hand.size * by, thick: hand.thick * Math.sqrt(by) });
function fitsIn(text: string, scale: number, free: readonly Area[]): Fit[] {
  const own = scaled(handOf(text), scale);
  const { w } = writeName(text, own);
  return free
    .filter(area => (area.x1 - area.x0) / w > SQUEEZE)
    .map(area => {
      const hand = scaled(own, Math.min(1, (0.97 * (area.x1 - area.x0)) / w));
      return { area, hand, ink: writeName(text, hand) };
    })
    .filter(({ area, ink }) => ink.h < area.y1 - area.y0);
}
// the best of the places he looks at: away from the others, and not too high or low
function placeFor(text: string, scale: number, free: readonly Area[], there: ChalkName[], rng: Rng): ChalkName | null {
  const fits = fitsIn(text, scale, free);
  const biggest = Math.max(...fits.map(f => sizeOf(f.area)));
  let best: ChalkName | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < TRIES && fits.length; i++) {
    const { area, hand, ink } = rng.pick(fits);
    if (rng.next() * biggest > sizeOf(area)) continue; // more men where there is more room
    const x = lerp(area.x0 + ink.w / 2, area.x1 - ink.w / 2, rng.next());
    const y = lerp(area.y0 + ink.h / 2, area.y1 - ink.h / 2, rng.next());
    const spot = { text, hand, ink, area, x, y, from: 0, to: 0 };
    const room = Math.min(1, ...there.map(other => apart(spot, other)));
    if (room < BETWEEN) continue;
    const score = room - Math.abs(y - 2.5) * 0.25;
    if (score <= bestScore) continue;
    best = spot;
    bestScore = score;
  }
  return best;
}
function menAnywhere(men: readonly string[], free: readonly Area[]): ChalkName[] {
  const rng = createRng(seedOf(men.join()));
  const width = (text: string): number => writeName(text, handOf(text)).w;
  const widest = [...men].sort((a, b) => width(b) - width(a));
  for (let scale = 1; scale > 0.2; scale *= SMALLER) {
    const placed: ChalkName[] = [];
    for (const text of widest) {
      const spot = placeFor(text, scale, free, placed, rng);
      if (!spot) break;
      placed.push(spot);
    }
    if (placed.length === men.length) return men.flatMap(text => placed.filter(p => p.text === text));
  }
  throw new Error(`no room for ${men.length} names`);
}
// Everyone on the shield, in the order they are written: the men themselves, then those the sergeant writes.
export function placeNames(men: readonly string[], fallen: readonly string[]): ChalkName[] {
  const list = sergeantsList(fallen);
  const names = [...menAnywhere(men, list.free), ...list.names];
  const total = men.length + fallen.length * LISTED;
  let at = 0;
  return names.map((name, i) => {
    const from = at;
    at += (i < men.length ? 1 : LISTED) / total;
    return { ...name, from, to: clamp(at, 0, 1) };
  });
}
