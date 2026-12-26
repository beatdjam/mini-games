// Plays a dive by itself: it knows the plan of the school, but the things in a room only once it has been inside.
// 'careful' settles all four slots with clues before it seals; 'guess' takes a relic and tries its luck.
import { createRng, turnToward, wrapAngle, yawToward } from '@engine/core/index.ts';
import type { Rng } from '@engine/core/index.ts';
import { KINDS, SEALS } from '../../src/data/ids.ts';
import type { AmmoId, PlaceId, SealId } from '../../src/data/ids.ts';
import { FOE_TUNE, GUN, SEAL, STEP } from '../../src/data/tune.ts';
import { altarPlace, altarUse, canChant, choose, leads, missing } from '../../src/logic/dive.ts';
import { above, earshot, eyeOf, flat, offAngle, sameFloor, vec } from '../../src/logic/geom.ts';
import { newWalker } from '../../src/logic/mind.ts';
import type { Walker } from '../../src/logic/mind.ts';
import { placeVec } from '../../src/logic/notebook.ts';
import { canStand, clearWalk, walkLengths } from '../../src/logic/path.ts';
import { ray, roomAt, sees } from '../../src/logic/space.ts';
import type { Controls, Foe, Game, Prop, Slot, Vec } from '../../src/logic/types.ts';
import { headFor } from '../../src/logic/walker.ts';
import { isOut } from '../../src/logic/watch.ts';

// 'novice' goes by the rooms that `leads` names, reads slowly, strays, and learns the rule with the kind.
export type Style = 'careful' | 'guess' | 'novice';
type Job =
  | { do: 'room'; at: Vec; room: string }
  | { do: 'prop'; at: Vec; prop: Prop }
  | { do: 'pool'; at: Vec; prop: Prop }
  | { do: 'ring'; at: Vec }
  | { do: 'seal'; at: Vec }
  | { do: 'leave'; at: Vec; prop: Prop };
export interface Bot {
  style: Style;
  wise: boolean; // keeps to what the anomaly's rule asks for
  rng: Rng;
  walker: Walker;
  yaw: number;
  pitch: number;
  job: Job | null;
  jobT: number;
  seen: Set<string>; // rooms it has been in
  skip: Set<string>; // props it gave up on
  rungAt: Vec[];
  errT: number; // the hand's error is drawn anew when this runs out
  errX: number;
  errY: number;
  waitT: number; // s until it handles the torch again
  strayed: number; // the number of clues at which it last thought of straying
  pauseT: number; // s it still stands: looking round a new room, reading, opening the notebook
  clues: number; // that it has read
  wasted: number; // s it has shot at the anomaly before the altar stood
  openT: number; // s the anomaly has been open: the hand needs a moment
  trial: number; // which thing it tries now (tryOut)
  turnT: number; // s it still keeps its back to mikaeri
  hide: Vec | null; // where it waits, off the sound or the light
  presses: boolean; // held `use` in the last step
  swaps: boolean; // changes to common rounds for every shade at the altar, and back
  tops: boolean; // shoots the binding up again before it chants on
  slip: Slot | null; // gets this slot wrong the first time
}
export const newBot = (g: Game, style: Style, seed: number, wise = true): Bot => ({
  ...{ style, wise, rng: createRng(seed ^ 0x5eed), walker: newWalker(), yaw: g.p.yaw, pitch: 0, job: null, jobT: 0 },
  ...{
    seen: new Set(),
    skip: new Set(),
    rungAt: [],
    errT: 0,
    errX: 0,
    errY: 0,
    waitT: 0,
    strayed: -1,
    pauseT: 0,
    clues: 0,
    wasted: 0,
    openT: 0,
    trial: -1,
    turnT: 0,
    hide: null,
    presses: false,
    swaps: false,
    tops: false,
    slip: null,
  },
});

const TURN = 7; // rad/s
const HAND = 0.022; // rad: how far the aim is off
const LOOK = 3; // s to look round a new room
const READ = 5; // s to read a clue and think about it
const REACT = 0.3; // s until it sees that the anomaly is open
const GIVE_UP = 3; // s of fire until it sees that rounds do not end the anomaly
const STRAY = 0.3; // of the times it goes to a new room
const NOVICE = { look: 8, read: 8, hand: 0.03, react: 0.6 };
const FIGHT = 14; // m: shades nearer than this are shot at

const known = (g: Game, b: Bot): Prop[] =>
  g.props.filter(p => !p.done && b.seen.has(p.room) && !b.skip.has(p.id) && p.kind !== 'switch' && p.kind !== 'exit');
function wanted(g: Game, b: Bot, p: Prop): boolean {
  const careful = b.style !== 'guess';
  const here = flat(p, g.p) < 9 && sameFloor(p, g.p);
  if (p.kind === 'trace') return careful && g.left.kind.length > 1;
  if (p.kind === 'pool') return careful && g.left.bind.length > 1;
  if (p.kind === 'paper') return careful && g.left.calm.length > 1;
  if (p.kind === 'relic') {
    const open = g.left.calm.some(c => c === p.what) && !g.relics.some(r => r === p.what);
    return open && (careful || !g.relics.some(r => g.left.calm.includes(r)));
  }
  return here;
}
const nearestBy = <T>(g: Game, list: T[], at: (t: T) => Vec): T | null => {
  if (!list.length) return null;
  const ways = walkLengths(g.school, g.p, list.map(at));
  const best = Math.min(...ways);
  return best < Infinity ? list[ways.indexOf(best)] : null;
};
const middle = (r: { x0: number; x1: number; z0: number; z1: number; level: number }): Vec => ({
  ...{ x: (r.x0 + r.x1) / 2, y: r.level * 3.6, z: (r.z0 + r.z1) / 2 },
});
// what is not settled is picked at random from what is left
function guess(g: Game, b: Bot): void {
  if (!g.chosen.kind) choose(g, 'kind', b.rng.pick(g.left.kind));
  if (!g.chosen.bind) choose(g, 'bind', b.rng.pick(g.left.bind));
  if (!g.chosen.place) choose(g, 'place', b.rng.pick(g.left.place));
  const calms = g.left.calm.filter(c => g.relics.includes(c));
  if (!g.chosen.calm && calms.length) choose(g, 'calm', b.rng.pick(calms));
}
// enough rounds of the chosen kind to try
const sealable = (g: Game): boolean => g.chosen.bind !== null;
// To the first room that `leads` names; now and then into another one before it
function follow(g: Game, b: Bot): Job | null {
  const list = leads(g).filter(l => !b.seen.has(l.room) || l.slot === 'place');
  if (!list.length) return null;
  const rooms = g.school.rooms.filter(r => r.kind !== 'stairs' && !b.seen.has(r.id));
  const [lead] = list;
  if (b.strayed !== g.clues.length && rooms.length) {
    b.strayed = g.clues.length;
    const others = rooms.filter(r => r.id !== lead.room);
    if (others.length && b.rng.next() < STRAY) {
      const r = nearestBy(g, b.rng.shuffle(others).slice(0, 4), middle) ?? others[0];
      return { do: 'room', at: middle(r), room: r.id };
    }
  }
  const room = g.school.rooms.find(r => r.id === lead.room);
  if (lead.slot === 'place') {
    const place = g.left.place.find(p => g.school.places[p].room === lead.room);
    return place ? { do: 'ring', at: placeVec(g, place) } : null;
  }
  return room ? { do: 'room', at: middle(room), room: room.id } : null;
}
function pickJob(g: Game, b: Bot): Job {
  if (g.stage === 'leave') {
    const exit = nearestBy(
      g,
      g.props.filter(p => p.kind === 'exit'),
      vec,
    );
    if (exit) return { do: 'leave', at: vec(exit), prop: exit };
  }
  const ready = (): boolean => {
    const m = missing(g);
    return m === null || m === 'altar';
  };
  if (b.style === 'guess' && g.relics.some(r => g.left.calm.includes(r))) guess(g, b);
  if (ready() && g.chosen.place && sealable(g)) return { do: 'seal', at: placeVec(g, g.chosen.place) };
  const prop = nearestBy(
    g,
    known(g, b).filter(p => wanted(g, b, p)),
    vec,
  );
  if (prop) return { do: prop.kind === 'pool' ? 'pool' : 'prop', at: vec(prop), prop };
  if (b.style === 'novice') {
    const job = follow(g, b);
    if (job) return job;
  }
  const room = nearestBy(
    g,
    g.school.rooms.filter(r => r.kind !== 'stairs' && !b.seen.has(r.id)),
    middle,
  );
  if (room) return { do: 'room', at: middle(room), room: room.id };
  // everything was seen: the bell at the places that are left, then luck
  const place = b.style !== 'guess' && g.left.place.length > 1 ? g.left.place : [];
  const rest = place.map(p => placeVec(g, p)).filter(p => !b.rungAt.some(r => flat(r, p) < 4 && sameFloor(r, p)));
  const ring = nearestBy(g, rest, p => p);
  if (ring) return { do: 'ring', at: ring };
  guess(g, b);
  if (ready() && g.chosen.place && sealable(g)) return { do: 'seal', at: placeVec(g, g.chosen.place) };
  const gate = g.props.filter(p => p.kind === 'exit')[0];
  return { do: 'leave', at: vec(gate), prop: gate };
}

interface Will {
  go: Vec | null; // where to walk
  away: Vec | null; // what to back off from, before anything else
  look: Vec | null; // what to look at (a point); the way ahead if null
  c: Controls;
}
// no wall and no window between
function clearShot(g: Game, at: Vec): boolean {
  const eye = eyeOf(g.p);
  const d = Math.max(0.01, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z));
  const dir = { x: (at.x - eye.x) / d, y: (at.y - eye.y) / d, z: (at.z - eye.z) / d };
  return ray(g.school, eye, dir, d - 0.05).what === 'none';
}
function aimAt(g: Game, b: Bot, w: Will, at: Vec, r: number, tight = false): boolean {
  w.look = at;
  const eye = eyeOf(g.p);
  const d = Math.max(0.5, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z));
  const yaw = Math.abs(wrapAngle(yawToward(at.x - eye.x, at.z - eye.z) - b.yaw));
  const pitch = Math.abs(Math.atan2(at.y - eye.y, flat(at, eye)) - b.pitch);
  w.c.aim = d > 3;
  return Math.max(yaw, pitch) < Math.atan2(r, d) + (tight ? 0 : HAND) && clearShot(g, at);
}
const chest = (f: Foe): Vec => above(f, FOE_TUNE[f.kind].tall * 0.6);
function threat(g: Game): Foe | null {
  let best: Foe | null = null;
  for (const f of g.foes) {
    if (f.state === 'dead' || f.state === 'rise' || flat(f, g.p) > FIGHT) continue;
    if (best && flat(f, g.p) >= flat(best, g.p)) continue;
    if (clearShot(g, chest(f))) best = f;
  }
  return best;
}
const rounds = (g: Game, k: AmmoId): number => g.p.reserve[k] + (g.p.ammo === k ? g.p.mag : 0);
// what to have in the gun when nothing else is asked for
function common(g: Game): AmmoId {
  if (rounds(g, 'ball') > 0) return 'ball';
  const others: SealId[] = ['salt', 'iron', 'paper'];
  others.sort((x, y) => rounds(g, y) - rounds(g, x));
  return others.find(k => k !== g.chosen.bind && rounds(g, k) > 0) ?? others[0];
}
function load(g: Game, w: Will, kind: AmmoId, least = 1): boolean {
  if (g.p.ammo === kind && g.p.mag >= Math.min(least, rounds(g, kind))) return g.p.mag > 0;
  if (g.p.doing === 'none') w.c.ammo = kind;
  return false;
}
function fight(g: Game, b: Bot, w: Will, foe: Foe): void {
  const d = flat(foe, g.p);
  if (g.p.mag <= 0) w.c.ammo = common(g);
  w.c.fire = aimAt(g, b, w, chest(foe), 0.28) && g.p.mag > 0;
  if (d < 5 || foe.state === 'wind') w.away = foe;
  else w.go = null;
}

// What the rule of the anomaly asks of someone who knows it
function respect(g: Game, w: Will, foe: Foe | null): void {
  const a = g.anomaly;
  const p = g.p;
  const near = isOut(g) && a.state !== 'bound' && sameFloor(a, p) ? flat(a, p) : Infinity;
  if (a.kind === 'mikaeri') {
    if (near > 16 || !sees(g.school, eyeOf(p), above(a, 1.4)) || (foe && flat(foe, p) < 5)) return;
    w.look = above(a, 1.4);
    w.c.fire = false;
    w.c.aim = false;
    // it cannot touch whoever looks at it: past it, as long as the eyes hold
    if (near < 1.6) w.away = a;
  } else if (a.kind === 'yobigoe') {
    if (near > 15) return;
    w.c.crouch = true;
    if (!foe || flat(foe, p) > 4) w.c.fire = false;
    // so near that even a soft step is heard: stand, and let it pass
    if (near < 2.8 && a.state === 'roam') {
      w.go = null;
      w.away = null;
      return;
    }
    // off the line between it and what it heard
    if (near < 1.9 || (a.state === 'hunt' && a.goal && flat(a.goal, p) < 2.5)) {
      w.away = a.goal && flat(a.goal, p) < 2.5 && near > 3 ? a.goal : a;
      w.c.crouch = near > 2.2;
    }
  } else {
    const dark = near < 27;
    if (dark === p.torch) w.c.light = true;
    if (!dark) return;
    if (!foe || flat(foe, p) > 5) w.c.fire = false;
    if (near < 1.8) w.away = a;
  }
}
// Someone who does not know the rule tries one thing after another
function tryOut(g: Game, b: Bot, w: Will): void {
  if (b.waitT <= 0) {
    b.waitT = 5;
    b.trial = b.rng.randi(0, 3);
    if (b.trial === 1) w.c.bell = true;
    if (b.trial === 2) w.c.light = true;
  }
  const a = g.anomaly;
  const p = g.p;
  if (b.trial === 0 && isOut(g) && b.waitT > 3.5) w.look = { x: p.x * 2 - a.x, y: p.y + 1.5, z: p.z * 2 - a.z };
  if (b.trial === 3 && altarUse(g) === 'candles' && b.waitT > 3) w.c.use = true;
}
// a place by the altar that is off the sound, still in reach of the binding
function aside(g: Game, from: Vec, far: number, altar: Vec = from): Vec | null {
  let best: Vec | null = null;
  for (let k = 0; k < 12; k++) {
    const at = {
      x: from.x + Math.sin((k * Math.PI) / 6) * far,
      y: from.y,
      z: from.z + Math.cos((k * Math.PI) / 6) * far,
    };
    if (!canStand(g.school, at) || !clearWalk(g.school, from, at)) continue;
    // away from where it comes from, but not far from the altar
    const worth = (o: Vec): number => flat(o, g.anomaly) - Math.max(0, flat(o, altar) - 4.5) * 5;
    if (!best || worth(at) > worth(best)) best = at;
  }
  return best;
}
const behind = (g: Game): Vec => ({ x: g.p.x * 2 - g.anomaly.x, y: g.p.y + 1.5, z: g.p.z * 2 - g.anomaly.z });
// Brings it to the altar by its rule, and to the moment when it is open
function lure(g: Game, b: Bot, w: Will, altar: Vec): void {
  const a = g.anomaly;
  const p = g.p;
  const near = isOut(g) ? flat(a, p) : Infinity;
  if (a.kind === 'mikaeri') {
    if (near === Infinity) return;
    // the back to it until it has come close, and then round
    if (b.turnT > 0) b.turnT -= STEP;
    // behind a window or a wall it has to be let come round
    const blocked = !clearShot(g, above(a, 1.4));
    if (blocked) b.turnT = 0.4;
    else if (near < 3.4) b.turnT = 0;
    else if (b.turnT <= 0 && offAngle(p, a) < 0.3) b.turnT = near > SEAL.field ? near / 3.4 - 1 : 0.95;
    w.look = b.turnT > 0 ? behind(g) : above(a, 1.4);
    // the eyes on it, to where there is room to turn round again
    if (near < 3.4 && !blocked) {
      if (!b.hide || flat(b.hide, p) < 0.6 || flat(b.hide, a) < 3) b.hide = aside(g, vec(p), 4, altar);
      w.go = b.hide;
    } else b.hide = null;
  } else if (a.kind === 'yobigoe') {
    const heardAt = a.goal && isOut(g) && a.charge > 0 ? a.goal : null;
    if (!heardAt) {
      // back to the altar, and ring there
      b.hide = null;
      if (isOut(g) && flat(p, altar) < 1.9 && p.bellT > 4 && near > 4) w.c.bell = true;
      else if (near < 3) w.go = null;
      return;
    }
    // off the sound, without another one; the altar stays in reach
    if (!b.hide || flat(b.hide, heardAt) < 2.8) b.hide = aside(g, vec(p), 3.4, altar);
    w.go = b.hide;
    w.c.crouch = near < 7;
  } else {
    if (p.torch) w.c.light = b.waitT <= 0;
    if (w.c.light) b.waitT = 0.5;
    // (the case comes first for whoever does not think of hikui)
    if (altarUse(g) !== null && !g.altar?.candles && (near > 3 || !isOut(g))) w.c.use = true;
    else b.hide ??= aside(g, altar, 2.6);
    if (!w.c.use && b.hide) w.go = b.hide;
  }
}
// a shade at the altar: with what is in the gun, or with common rounds for whoever will change every time
function clear(g: Game, b: Bot, w: Will, foe: Foe, bind: SealId): void {
  const kind = b.swaps && rounds(g, 'ball') > 0 ? 'ball' : bind;
  fight(g, b, w, foe);
  if (g.p.mag <= 0 || (b.swaps && g.p.ammo !== kind)) {
    w.c.fire = false;
    w.c.ammo = rounds(g, kind) > 0 ? kind : common(g);
  }
}
function seal(g: Game, b: Bot, w: Will, foe: Foe | null): void {
  const a = g.anomaly;
  const p = g.p;
  const bind = g.chosen.bind;
  if (!bind || !g.chosen.place) return;
  if (b.slip) {
    const wrong = { kind: KINDS, bind: SEALS, calm: g.relics, place: [] }[b.slip].find(
      v => v !== g.truth[b.slip ?? 'kind'],
    );
    if (wrong) Object.assign(g.chosen, { [b.slip]: wrong });
    b.slip = null;
  }
  if (altarPlace(g)) {
    w.go = null;
    w.c.use = !foe;
    return;
  }
  if (!g.altar || g.altar.place !== g.chosen.place) return;
  // fills up when it is low and nothing is near; with nothing left, as soon as no shade is upon it
  const none = rounds(g, bind) === 0;
  const hunted = isOut(g) && a.kind !== 'mikaeri' && a.state === 'hunt' && flat(a, p) < 6;
  const calm = !(foe && flat(foe, p) < (none ? 4 : 6)) && (none || !hunted);
  // (the wait for the anomaly is the time to fill up)
  const low = a.state === 'bound' ? 1 : !isOut(g) || flat(a, p) > 10 ? 45 : 25;
  if (calm && rounds(g, bind) < low && !canChant(g)) {
    if (altarUse(g) === 'spare') {
      w.c.use = true;
      w.go = null;
      if (a.kind === 'mikaeri' && isOut(g)) w.look = above(a, 1.4);
      return;
    }
    if (none && flat(p, g.altar) > SEAL.chantReach) return;
  }
  if (flat(p, g.altar) < 1.8 && sameFloor(p, g.altar)) w.go = null;
  else if (!sameFloor(p, g.altar) && !foe) return;
  const close = foe && flat(foe, p) < 5 ? foe : null;
  if (a.bind < 20 && p.mag > 0) b.tops = true;
  if (a.bind > 85 || rounds(g, bind) === 0) b.tops = false;
  if (canChant(g) && !close && !b.tops) {
    w.go = null;
    // the pause to put a magazine in is while the binding is still strong
    if (p.mag < 8 && a.bind > 40 && p.reserve[bind] > 0) w.c.ammo = bind;
    w.look = above(a, 1.4);
    w.c.use = true;
    return;
  }
  if (close && (a.state === 'bound' || !isOut(g) || flat(a, p) > 5)) {
    clear(g, b, w, close, bind);
    if (a.state === 'bound') w.away = null;
    return;
  }
  // the knowing keep their rounds until it is open, or bound and running out
  b.openT = a.open > 0 ? b.openT + STEP : 0;
  if (b.wise && a.state !== 'bound' && b.openT < (b.style === 'novice' ? NOVICE.react : REACT) && a.bind < 70) {
    if (foe && flat(foe, p) < 6) clear(g, b, w, foe, bind);
    else if (load(g, w, bind, 16)) lure(g, b, w, g.altar);
    else if (isOut(g) && a.kind === 'mikaeri') w.look = above(a, 1.4);
    return;
  }
  const inReach = isOut(g) && flat(a, g.altar) < SEAL.field - 0.3 && sameFloor(a, g.altar);
  if (inReach) {
    if (load(g, w, bind)) {
      const high = [1.1, 1.5, 1.8].find(h => clearShot(g, above(a, h))) ?? 1.1;
      w.c.fire = aimAt(g, b, w, above(a, high), 0.22);
    } else w.look = above(a, 1.4);
    if (a.state !== 'bound' && flat(a, p) < 2.5 && a.kind !== 'mikaeri') w.away = a;
    return;
  }
  if (foe && flat(foe, p) < 8) clear(g, b, w, foe, bind);
  else load(g, w, bind, 24);
  if (!b.wise) tryOut(g, b, w);
}
function testPool(g: Game, b: Bot, w: Will, pool: Prop): void {
  const kind = g.left.bind[0];
  if (flat(pool, g.p) > 3.5 || !sees(g.school, eyeOf(g.p), above(pool, 0.1))) return;
  w.go = null;
  if (load(g, w, kind)) w.c.fire = aimAt(g, b, w, above(pool, 0.02), 0.3, true);
  else w.look = above(pool, 0.1);
}
function work(g: Game, b: Bot, w: Will, job: Job, foe: Foe | null): void {
  const p = g.p;
  if (job.do === 'seal') seal(g, b, w, foe);
  else if (job.do === 'pool' && !foe) testPool(g, b, w, job.prop);
  else if (job.do === 'ring' && flat(job.at, p) < 3 && sameFloor(job.at, p)) {
    w.c.bell = true;
    if (p.bellT > 2.5) b.rungAt.push(vec(p));
  } else if ((job.do === 'prop' || job.do === 'leave') && g.near && g.near.kind !== 'switch') {
    if (g.near.id !== job.prop.id && flat(job.prop, p) > 1.6) return;
    w.go = null;
    w.look = above(job.prop, 0.9);
    w.c.use = !foe || job.do === 'leave';
  }
}
function jobDone(g: Game, b: Bot, job: Job): boolean {
  if (g.stage === 'leave') return job.do !== 'leave';
  if (job.do === 'room') return b.seen.has(job.room);
  if (job.do === 'ring') return b.rungAt.some(r => flat(r, job.at) < 4 && sameFloor(r, job.at));
  if (job.do === 'seal') {
    if (!sealable(g)) return true;
    const m = missing(g);
    return (m !== null && m !== 'altar') || flat(job.at, placeVec(g, g.chosen.place as PlaceId)) > 0.1; // place is set when nothing but the altar is missing
  }
  return job.prop.done || (job.do !== 'leave' && !wanted(g, b, job.prop));
}
// a ring on the way, where it may tell something new
function ringOnWay(g: Game, b: Bot, w: Will, foe: Foe | null): void {
  if (b.style !== 'careful' || g.left.place.length < 2 || foe || isOut(g) || g.p.bellT < 3 || g.t < 20) return;
  if (b.rungAt.some(r => earshot(r, g.p) < 11)) return;
  w.c.bell = true;
  b.rungAt.push(vec(g.p));
}
function steer(g: Game, b: Bot, w: Will, dt: number): void {
  const p = g.p;
  let dx = 0;
  let dz = 0;
  if (w.away) {
    const d = Math.max(0.01, flat(w.away, p));
    dx = (p.x - w.away.x) / d;
    dz = (p.z - w.away.z) / d;
    // along the wall rather than into it
    if (!sees(g.school, above(p, 1), { x: p.x + dx, y: p.y + 1, z: p.z + dz })) [dx, dz] = [-dz, dx];
  } else if (w.go) {
    const to = headFor(g, b.walker, p, w.go, dt);
    const d = to ? flat(to, p) : 0;
    if (to && d > 0.05) {
      dx = (to.x - p.x) / d;
      dz = (to.z - p.z) / d;
    }
  }
  const moving = dx !== 0 || dz !== 0;
  if (b.errT <= 0) {
    b.errT = 0.25;
    const hand = b.style === 'novice' ? NOVICE.hand : HAND;
    b.errX = b.rng.rand(-hand, hand);
    b.errY = b.rng.rand(-hand, hand);
  }
  const eye = eyeOf(p);
  if (w.look) {
    const yaw = yawToward(w.look.x - eye.x, w.look.z - eye.z) + b.errX;
    const pitch = Math.atan2(w.look.y - eye.y, Math.max(0.3, flat(w.look, eye))) + b.errY;
    b.yaw = turnToward(b.yaw, yaw, TURN * dt);
    b.pitch += Math.max(-TURN * dt, Math.min(TURN * dt, pitch - b.pitch));
  } else {
    if (moving) b.yaw = turnToward(b.yaw, yawToward(dx, dz), TURN * dt);
    b.pitch *= 0.9;
  }
  w.c.yaw = b.yaw;
  w.c.pitch = b.pitch;
  w.c.mx = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw);
  w.c.mz = -dx * Math.sin(b.yaw) - dz * Math.cos(b.yaw);
}
export function think(g: Game, b: Bot, dt: number): Controls {
  const p = g.p;
  b.yaw += p.kick?.side ?? 0;
  b.pitch += p.kick?.up ?? 0;
  const novice = b.style === 'novice';
  // the notebook tells the rule with the name
  if (novice) b.wise = g.left.kind.length === 1;
  b.errT -= dt;
  b.waitT -= dt;
  b.jobT += dt;
  const room = roomAt(g.school, p.x, p.z, p.y);
  if (room && !b.seen.has(room)) {
    b.seen.add(room);
    b.pauseT = novice ? NOVICE.look : LOOK;
  }
  if (g.clues.length > b.clues) {
    b.clues = g.clues.length;
    b.pauseT = novice ? NOVICE.read : READ;
  }
  if (!b.job || jobDone(g, b, b.job)) {
    b.job = pickJob(g, b);
    b.hide = null;
    b.jobT = 0;
    b.walker = newWalker();
  } else if (b.jobT > 45 && (b.job.do === 'prop' || b.job.do === 'pool')) {
    b.skip.add(b.job.prop.id);
    b.job = null;
  }
  const c: Controls = {
    ...{ mx: 0, mz: 0, yaw: b.yaw, pitch: b.pitch, fire: false, aim: false, sprint: false, crouch: false },
    ...{ use: false, reload: false, ammo: null, light: false, bell: false, heal: false },
  };
  const w: Will = { go: b.job?.at ?? null, away: null, look: null, c };
  const foe = threat(g);
  if (foe || isOut(g) || g.stage === 'leave') b.pauseT = 0;
  b.pauseT -= dt;
  if (b.pauseT > 0) w.go = null;
  const sealing = b.job?.do === 'seal' && !!g.altar && flat(p, g.altar) < 12 && sameFloor(p, g.altar);
  if (foe && !sealing && b.job?.do !== 'leave') fight(g, b, w, foe);
  if (b.job) work(g, b, w, b.job, foe);
  // a blow breaks off the use: the key has to be pressed anew
  if (p.hurtT < 0.1) c.use = false;
  const calm = !foe && p.doing === 'none' && !(sealing && isOut(g));
  if (calm && p.hp <= 55 && p.bandages > 0) c.heal = true;
  else if (calm && !sealing && b.job?.do !== 'pool' && (p.ammo !== common(g) || p.mag < 12)) c.ammo = common(g);
  ringOnWay(g, b, w, foe);
  const a = g.anomaly;
  if (b.wise && !sealing) respect(g, w, foe);
  else if (!b.wise && !sealing && !foe && isOut(g) && flat(a, p) < 10 && b.wasted < GIVE_UP) {
    c.fire = aimAt(g, b, w, above(a, 1.1), 0.25);
    if (c.fire) b.wasted += dt;
  }
  // runs only when it is after nothing and nothing listens
  c.sprint = !w.look && !c.crouch && b.job?.do === 'leave';
  steer(g, b, w, dt);
  if (offAngle(p, { x: p.x + p.vx, y: 0, z: p.z + p.vz }) > 1) c.sprint = false;
  // held and nothing comes of it: press anew
  if (c.use && b.presses && p.doing === 'none') c.use = false;
  b.presses = c.use;
  if (g.p.mag > GUN.mag) throw new Error('the magazine holds too much');
  return c;
}
