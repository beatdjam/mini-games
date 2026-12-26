// What to do next, down to the room and the way there. It keeps to one aim until that is done, so that the line at the
// top left does not jump about with every step.
import { wrapAngle, yawToward } from '@engine/core/index.ts';
import { AMMO, type SealId } from '../../data/ids.ts';
import type { Room } from '../../data/school/types.ts';
import { flat } from '../../logic/geom.ts';
import { clearWalk, findPath } from '../../logic/path.ts';
import { missing } from '../../logic/seal.ts';
import { levelBase, roomAt } from '../../logic/space.ts';
import { leads } from '../../logic/dive.ts';
import type { Game, Slot, Vec } from '../../logic/types.ts';
import { roomById } from './rooms.ts';

export type Job = 'trace' | 'pool' | 'paper' | 'bell' | 'relic' | 'altar' | 'leave';
export interface Aim {
  room: Room;
  at: Vec;
}
export interface Way {
  turn: number; // rad from where the player looks, + to the left
  far: number; // m to walk
}
const JOBS: Record<Slot, Job> = { kind: 'trace', bind: 'pool', calm: 'paper', place: 'bell' };
const WAY_EVERY = 0.3; // s
const AHEAD = 3.5; // m along the way: where the arrow points
const PROBE = 0.6; // m between two points that are tried
const HERE = 5; // m: near enough to look for it with one's own eyes
export const SLOTS: readonly Slot[] = ['kind', 'bind', 'calm', 'place'];

// the round to try on a pool: the one in the gun if it is still in question, else the first that is
export function roundToTry(g: Game): SealId | null {
  const open = g.left.bind.filter(id => g.p.reserve[id] > 0 || g.p.ammo === id);
  return open.find(id => id === g.p.ammo) ?? AMMO.flatMap(id => open.filter(o => o === id))[0] ?? null;
}
const middle = (r: Room): Vec => ({ x: (r.x0 + r.x1) / 2, y: levelBase(r.level), z: (r.z0 + r.z1) / 2 });
// the first thing to find of all, in the room where the first dive begins
function firstFind(g: Game): Aim | null {
  const lead = g.clues.length ? undefined : leads(g)[0];
  const room = lead && roomById(g.school, lead.room);
  return room ? { room, at: middle(room) } : null;
}
// what the line at the top left tells to do: the open slots in their order, then the relic and the altar
export function jobNow(g: Game): Job | null {
  if (g.stage === 'leave') return 'leave';
  if (g.stage !== 'enter' && g.stage !== 'search' && g.stage !== 'seal') return null;
  const lack = missing(g);
  if (lack === 'relic' || lack === 'altar') return lack;
  const open = lack && SLOTS.find(s => g.left[s].length > 1);
  return open ? JOBS[open] : null;
}

export interface Guide {
  // `guided`: nothing was ever found yet, so the room to begin in is shown
  tick: (g: Game, yaw: number, guided: boolean, dt: number) => void;
  aim: () => Aim | null;
  way: (g: Game) => Way | null; // null once there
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
    tick(g, yaw, guided, dt) {
      wayT -= dt;
      if (wayT <= 0) {
        wayT = WAY_EVERY;
        aim = guided ? firstFind(g) : null;
        if (!aim) next = null;
        look(g);
        next = ahead(g);
      }
      const p = next;
      if (p) turn = wrapAngle(yawToward(p.x - g.p.x, p.z - g.p.z) - yaw);
    },
    aim: () => aim,
    way(g) {
      if (!aim || !way.length || roomAt(g.school, g.p.x, g.p.z, g.p.y) === aim.room.id) return null;
      if (far < HERE) return null;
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
