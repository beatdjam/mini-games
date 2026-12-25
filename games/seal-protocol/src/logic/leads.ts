// Where to go next: the rooms that still hold a clue for a slot that is open. The room only, not the spot in it.
import type { RoomId } from '../data/ids.ts';
import { firstRoom } from './layout.ts';
import { mindOf } from './mind.ts';
import { placeVec } from './notebook.ts';
import { walkLengths } from './path.ts';
import { roomAt } from './space.ts';
import type { Game, Lead, Prop, PropKind, Slot, Vec } from './types.ts';

const CLUES: Record<Exclude<Slot, 'place'>, PropKind> = { kind: 'trace', bind: 'pool', calm: 'paper' };

function openProps(g: Game): { slot: Slot; prop: Prop }[] {
  const out: { slot: Slot; prop: Prop }[] = [];
  for (const slot of ['kind', 'bind', 'calm'] as const) {
    if (g.left[slot].length < 2) continue;
    for (const prop of g.props) if (prop.kind === CLUES[slot] && !prop.done) out.push({ slot, prop });
  }
  // the relic is known, and still lies somewhere
  const [calm] = g.left.calm;
  if (g.left.calm.length === 1 && !g.relics.includes(calm)) {
    const prop = g.props.find(p => p.kind === 'relic' && p.what === calm && !p.done);
    if (prop) out.push({ slot: 'calm', prop });
  }
  return out;
}
function workOut(g: Game): Lead[] {
  const found: { slot: Slot; room: RoomId; at: Vec }[] = openProps(g).map(({ slot, prop }) => ({
    ...{ slot, room: prop.room, at: prop },
  }));
  // a ring of the bell at a place always settles that one
  if (g.left.place.length > 1)
    for (const p of g.left.place) found.push({ slot: 'place', room: g.school.places[p].room, at: placeVec(g, p) });
  const ways = walkLengths(
    g.school,
    g.p,
    found.map(f => f.at),
  );
  const first = g.clues.length ? null : firstRoom(g.school);
  const far = found.map((f, i) => (f.room === first ? -1 : ways[i]));
  const order = found.map((_, i) => i).sort((a, b) => far[a] - far[b]);
  const seen = new Set<string>();
  const list: Lead[] = [];
  for (const i of order) {
    const { slot, room } = found[i];
    if (seen.has(`${slot} ${room}`)) continue;
    seen.add(`${slot} ${room}`);
    list.push({ slot, room });
  }
  return list;
}
// The nearest first; the room to begin in comes first until a clue is found. Cheap to ask every frame: it is worked out
// anew when the player enters another room or finds something.
export function leads(g: Game): Lead[] {
  const m = mindOf(g);
  const left = g.left.kind.length + g.left.bind.length * 10 + g.left.calm.length * 100 + g.left.place.length * 1000;
  const done = g.props.reduce((n, p) => n + (p.done ? 1 : 0), 0);
  const key = `${roomAt(g.school, g.p.x, g.p.z, g.p.y)} ${left} ${done} ${g.clues.length}`;
  if (m.leads?.key !== key) m.leads = { key, list: workOut(g) };
  return m.leads.list;
}
