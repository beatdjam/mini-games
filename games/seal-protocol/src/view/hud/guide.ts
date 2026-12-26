// What to do next, down to the room and the way there. It keeps to one aim until that is done, so that the line at the
// top left does not jump about with every step.
import { wrapAngle, yawToward } from '@engine/core/index.ts';
import { AMMO, type SealId } from '../../data/ids.ts';
import type { Room } from '../../data/school/types.ts';
import { flat } from '../../logic/geom.ts';
import { clearWalk, findPath } from '../../logic/path.ts';
import { missing } from '../../logic/seal.ts';
import { levelBase, roomAt, spotVec } from '../../logic/space.ts';
import { leads } from '../../logic/dive.ts';
import type { Game, Lead, Slot, Vec } from '../../logic/types.ts';
import { roomById } from './rooms.ts';

export type Job = 'trace' | 'pool' | 'paper' | 'bell' | 'relic' | 'altar' | 'leave';
export interface Aim {
  job: Job;
  room: Room;
  at: Vec;
}
export interface Way {
  turn: number; // rad from where the player looks, + to the left
  far: number; // m to walk
}
const JOBS: Record<Slot, Job> = { kind: 'trace', bind: 'pool', calm: 'paper', place: 'bell' };
// (once the relic is known, its room is what a lead for the calming tells)
const jobOf = (g: Game, slot: Slot): Job => (slot === 'calm' && g.left.calm.length === 1 ? 'relic' : JOBS[slot]);
const WAY_EVERY = 0.3; // s
const AHEAD = 3.5; // m along the way: where the arrow points
const PROBE = 0.6; // m between two points that are tried
const HERE_SPOT = 1.5; // the same for the altar's place and the way out
const HERE = 5; // m: near enough to look for it with one's own eyes
export const SLOTS: readonly Slot[] = ['kind', 'bind', 'calm', 'place'];

// the round to try on a pool: the one in the gun if it is still in question, else the first that is
export function roundToTry(g: Game): SealId | null {
  const open = g.left.bind.filter(id => g.p.reserve[id] > 0 || g.p.ammo === id);
  return open.find(id => id === g.p.ammo) ?? AMMO.flatMap(id => open.filter(o => o === id))[0] ?? null;
}
const middle = (r: Room): Vec => ({ x: (r.x0 + r.x1) / 2, y: levelBase(r.level), z: (r.z0 + r.z1) / 2 });
// where to walk for a lead: to the thing itself in a corridor or a yard, and only into the room elsewhere
function placeOf(g: Game, lead: Lead, room: Room): Vec {
  const job = jobOf(g, lead.slot);
  if (job === 'bell') {
    const s = Object.values(g.school.places).find(p => p.room === room.id);
    return s ? spotVec(g.school, s) : middle(room);
  }
  const things = g.props.filter(
    q => q.kind === job && (job !== 'relic' || q.what === g.left.calm[0]) && q.room === lead.room && !q.done,
  );
  return things.sort((a, b) => flat(a, g.p) - flat(b, g.p))[0] ?? middle(room);
}
function fromLeads(g: Game, now: Aim | null): Aim | null {
  const list = leads(g);
  const kept = now && list.find(l => jobOf(g, l.slot) === now.job && l.room === now.room.id);
  const lead = kept || list[0];
  const room = lead && roomById(g.school, lead.room);
  return room ? { job: jobOf(g, lead.slot), room, at: placeOf(g, lead, room) } : null;
}
function nextAim(g: Game, now: Aim | null): Aim | null {
  const { calm, place } = g.chosen;
  const to = (job: Job, at: Vec, id: string): Aim | null => {
    const room = roomById(g.school, id);
    return room && { job, at, room };
  };
  if (g.stage === 'leave') {
    const exits = [g.school.exits.gate, g.school.exits.back].map(s => ({ s, at: spotVec(g.school, s) }));
    const [{ s, at }] = exits.sort((a, b) => flat(a.at, g.p) - flat(b.at, g.p));
    return to('leave', at, s.room);
  }
  if (g.stage !== 'enter' && g.stage !== 'search' && g.stage !== 'seal') return null;
  const lack = missing(g);
  if (lack === 'relic' && calm) {
    const q = g.props.find(o => o.kind === 'relic' && o.what === calm && !o.done);
    return q ? to('relic', q, q.room) : null;
  }
  if (lack === 'altar' && place)
    return to('altar', spotVec(g.school, g.school.places[place]), g.school.places[place].room);
  return lack ? fromLeads(g, now) : null;
}

export interface Guide {
  tick: (g: Game, yaw: number, dt: number) => void;
  aim: () => Aim | null;
  way: () => Way | null;
  // the slots this dive asks for, and how many of them are settled
  progress: (g: Game) => { done: number; of: number };
  given: () => readonly Slot[]; // known from the request
  reset: (g: Game) => void;
}
export function createGuide(): Guide {
  let aim: Aim | null = null;
  let way: Vec[] = [];
  let far = 0;
  let wayT = 0;
  let turn = 0;
  let next: Vec | null = null;
  let given: Slot[] = [];
  function look(g: Game): void {
    way = aim ? (findPath(g.school, g.p, aim.at) ?? []) : [];
    far = 0;
    let from: Vec = g.p;
    for (const p of way) {
      far += flat(from, p);
      from = p;
    }
  }
  // the farthest point of the way, a few steps ahead at most, that can be walked to in a straight line: so the arrow
  // leads through a door and not at the wall beside it
  function ahead(g: Game): Vec | null {
    let best = way[0] ?? null;
    let from: Vec = g.p;
    let gone = 0;
    for (const p of way) {
      const d = flat(from, p);
      const n = Math.max(1, Math.ceil(d / PROBE));
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const at = { x: from.x + (p.x - from.x) * k, y: from.y + (p.y - from.y) * k, z: from.z + (p.z - from.z) * k };
        if (gone + d * k > AHEAD || !clearWalk(g.school, g.p, at)) return best;
        best = at;
      }
      gone += d;
      from = p;
    }
    return best;
  }
  return {
    tick(g, yaw, dt) {
      wayT -= dt;
      if (wayT <= 0) {
        wayT = WAY_EVERY;
        aim = nextAim(g, aim);
        look(g);
        next = ahead(g);
      }
      const p = next;
      if (p) turn = wrapAngle(yawToward(p.x - g.p.x, p.z - g.p.z) - yaw);
    },
    aim: () => aim,
    way() {
      if (!aim || !way.length) return null;
      if (far < (aim.job === 'leave' || aim.job === 'altar' ? HERE_SPOT : HERE)) return null;
      return { turn, far };
    },
    progress(g) {
      const asked = SLOTS.filter(s => !given.includes(s));
      return { done: asked.filter(s => g.left[s].length === 1).length, of: asked.length };
    },
    given: () => given,
    reset(g) {
      given = SLOTS.filter(s => g.left[s].length === 1);
      aim = null;
      way = [];
      wayT = 0;
    },
  };
}
// in the room of the aim already: the arrow is of no more use there. In the wide places, and on the way to one spot, it is
const WIDE = ['corridor', 'yard', 'gym'];
export const isThere = (g: Game, aim: Aim): boolean =>
  !WIDE.includes(aim.room.kind) &&
  aim.job !== 'leave' &&
  aim.job !== 'altar' &&
  roomAt(g.school, g.p.x, g.p.z, g.p.y) === aim.room.id;
