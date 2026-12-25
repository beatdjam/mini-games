// Where clues are still to be found, the nearest first: one entry for each open slot and room
import * as dive from '../../logic/dive.ts';
import { earshot } from '../../logic/geom.ts';
import { spotVec } from '../../logic/space.ts';
import type { Game, Prop, Slot } from '../../logic/types.ts';

export interface Lead {
  slot: Slot;
  room: string;
}
// (the rules' own list, once they have one)
const rules: typeof dive & { leads?: (g: Game) => Lead[] } = dive;

export const isOpenSlot = (g: Game, slot: Slot): boolean => g.left[slot].length > 1;
function speaks(g: Game, q: Prop): Slot | null {
  if (q.done) return null;
  if (q.kind === 'trace' && isOpenSlot(g, 'kind')) return 'kind';
  if (q.kind === 'pool' && isOpenSlot(g, 'bind')) return 'bind';
  if (q.kind === 'paper' && isOpenSlot(g, 'calm') && g.left.calm.some(id => id === q.what)) return 'calm';
  return null;
}
function ownLeads(g: Game): Lead[] {
  const found: (Lead & { far: number })[] = [];
  const add = (slot: Slot | null, room: string, far: number): void => {
    if (slot && !found.some(l => l.slot === slot && l.room === room)) found.push({ slot, room, far });
  };
  for (const q of g.props) add(speaks(g, q), q.room, earshot(g.p, q));
  if (isOpenSlot(g, 'place'))
    for (const id of g.left.place) {
      const s = g.school.places[id];
      add('place', s.room, earshot(g.p, spotVec(g.school, s)));
    }
  return found.sort((a, b) => a.far - b.far).map(({ slot, room }) => ({ slot, room }));
}
export const leadsOf = (g: Game): Lead[] => rules.leads?.(g) ?? ownLeads(g);
