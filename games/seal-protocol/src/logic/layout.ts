// Lays the clues, the relics and the supplies out for one dive. A prop's y is the floor under it: the view knows how
// high the desk is.
import { CALMS } from '../data/ids.ts';
import type { Lesson, RoomId } from '../data/ids.ts';
import type { Room, School, Spot } from '../data/school/types.ts';
import type { Rng } from '@engine/core/index.ts';
import { COUNT, LOOT, SUPPLIES, USE } from '../data/tune.ts';
import { flat } from './geom.ts';
import { spotVec } from './space.ts';
import type { Game, Prop, PropKind } from './types.ts';

// The room to begin in: on the ground, with a lamp that is lit, or at least one that can be, near the start
export function firstRoom(school: School): RoomId | null {
  const start = spotVec(school, school.start);
  const far = (r: Room): number =>
    flat({ x: (r.x0 + r.x1) / 2, y: 0, z: (r.z0 + r.z1) / 2 }, start) - (r.start ? 1e3 : 0);
  const open = school.rooms.filter(r => r.level === 0 && r.lamps && school.spots.trace.some(s => s.room === r.id));
  return open.sort((a, b) => far(a) - far(b))[0]?.id ?? null;
}
// n spots in a random order, a new room each time as long as there are any
function draw(rng: Rng, spots: Spot[], n: number, first: RoomId | null = null): Spot[] {
  const open = rng.shuffle([...spots]);
  const taken: Spot[] = [];
  const rooms = new Set<string>();
  const begin = open.findIndex(s => s.room === first);
  if (begin >= 0) {
    taken.push(...open.splice(begin, 1));
    rooms.add(taken[0].room);
  }
  while (taken.length < n && open.length) {
    const i = Math.max(
      0,
      open.findIndex(s => !rooms.has(s.room)),
    );
    const [s] = open.splice(i, 1);
    if (rooms.has(s.room)) rooms.clear();
    rooms.add(s.room);
    taken.push(s);
  }
  return taken;
}
export function layProps(school: School, rng: Rng, truth: Game['truth'], lesson: Lesson): Prop[] {
  const props: Prop[] = [];
  const put = (kind: PropKind, s: Spot, what: string, need: number): void => {
    const id = `${kind}${props.length}`;
    props.push({ id, kind, room: s.room, what, ...spotVec(school, s), done: false, need });
  };
  // Every trace is the mark of the one that is here. Which kind it crosses off is told when it is found
  // (`traceClue`), so any two of them settle the kind.
  for (const s of draw(rng, school.spots.trace, COUNT.trace, firstRoom(school))) put('trace', s, truth.kind, USE.trace);
  for (const s of draw(rng, school.spots.pool, COUNT.pool)) put('pool', s, 'pool', 0);
  if (lesson > 1) {
    // a paper speaks of the relic that it crosses off: each wrong one once, then again as spares
    const wrong = rng.shuffle(CALMS.filter(c => c !== truth.calm));
    draw(rng, school.spots.paper, COUNT.paper).forEach((s, i) => put('paper', s, wrong[i % wrong.length], USE.paper));
    const relics = rng.shuffle([...CALMS]);
    draw(rng, school.spots.relic, relics.length).forEach((s, i) => put('relic', s, relics[i], USE.relic));
  }
  draw(rng, school.spots.supply, COUNT.supply).forEach((s, i) =>
    put('supply', s, SUPPLIES[i % SUPPLIES.length], USE.supply),
  );
  const loot = rng.shuffle([...LOOT]);
  draw(rng, school.spots.loot, COUNT.loot).forEach((s, i) => put('loot', s, loot[i % loot.length], USE.loot));
  for (const s of school.spots.switch) {
    if (school.rooms.some(r => r.id === s.room && r.lamps)) put('switch', s, s.room, USE.switch);
  }
  put('exit', school.exits.gate, 'gate', USE.exit);
  put('exit', school.exits.back, 'back', USE.exit);
  return props;
}
