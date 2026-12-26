// The one rule that each anomaly goes by. A rule looks at the dive as it is and says where the anomaly heads, how fast,
// and whether it is after the player now.
import type { KindId } from '../data/ids.ts';
import { ANOMALY, HIKUI, MIKAERI, SEAL, YOBIGOE } from '../data/tune.ts';
import { above, earshot, eyeOf, flat, sameFloor, spotFar, vec } from './geom.ts';
import { mindOf } from './mind.ts';
import { roomAt, sees, spotVec } from './space.ts';
import { isSealing, snuff } from './seal.ts';
import type { Game, Vec } from './types.ts';
import { watched } from './watch.ts';

export interface Plan {
  goal: Vec | null;
  speed: number;
  hunts: boolean;
  touches: boolean; // it may begin its blow
  open: boolean; // its rule has caught it out: the binding takes hold in full
}
// A place to wander to while nothing draws it. An altar keeps it about: near, but not in the field unless it is lured.
function stroll(g: Game): Vec | null {
  const m = mindOf(g).anomaly;
  if (m.stroll && flat(m.stroll, g.anomaly) > 1 && m.walker.stuckT < 0.5) return m.stroll;
  if (g.altar && isSealing(g)) {
    const altar = g.altar;
    const about = g.school.spots.anomaly
      .map(s => spotVec(g.school, s))
      .filter(s => sameFloor(s, altar) && spotFar(s, altar, SEAL.field, ANOMALY.about) && flat(s, g.anomaly) > 1);
    m.stroll = about.length ? g.rng.pick(about) : vec(altar);
    return m.stroll;
  }
  const near = g.school.spots.anomaly
    .map(s => spotVec(g.school, s))
    .filter(s => sameFloor(s, g.anomaly) && spotFar(s, g.anomaly, 2, 18));
  m.stroll = near.length ? g.rng.pick(near) : null;
  return m.stroll;
}

// Cannot move while it is looked at; else it comes, without a sound. Looking too long makes the player blink.
// Open: for a moment, when the player let it come and then turned round.
function mikaeri(g: Game, dt: number): Plan {
  const a = g.anomaly;
  const mind = mindOf(g);
  const m = mind.anomaly;
  const seen = watched(g);
  a.charge = seen ? 1 : 0;
  m.openT = Math.max(0, m.openT - dt);
  if (seen) {
    if (m.creepT >= MIKAERI.creep && flat(a, g.p) < MIKAERI.openNear) m.openT = MIKAERI.openSec;
    m.creepT = 0;
    m.stareT += dt;
    if (m.stareT >= MIKAERI.stareSec) {
      m.stareT = 0;
      mind.blinkT = MIKAERI.blinkSec;
      g.emit({ type: 'blink' });
    }
    return { goal: null, speed: 0, hunts: a.state === 'hunt', touches: false, open: m.openT > 0 };
  }
  // a blink is not the player's own doing
  if (mind.blinkT <= 0) {
    m.stareT = Math.max(0, m.stareT - dt * 2);
    m.creepT += dt;
  }
  m.openT = 0;
  const d = flat(a, g.p);
  if (d > ANOMALY.notice)
    return { goal: stroll(g), speed: MIKAERI.farSpeed, hunts: false, touches: false, open: false };
  const speed = mind.blinkT > 0 ? MIKAERI.blinkSpeed : d > MIKAERI.far ? MIKAERI.farSpeed : MIKAERI.speed;
  return { goal: vec(g.p), speed, hunts: d <= MIKAERI.far, touches: true, open: false };
}

// Blind. Goes to the last sound it heard, and listens there. Whoever makes none it passes by, however near.
// Open: while it listens where the sound was and nobody is. It does not turn to another sound before it has done so.
function yobigoe(g: Game, dt: number): Plan {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  const heard = mindOf(g).sounds.filter(s => (s.byPlayer || s.what === 'fall') && earshot(s.at, a) <= s.loud);
  // the cry of a shade covers the shot that felled it
  const sound = heard.find(s => s.what === 'fall') ?? heard[heard.length - 1];
  if (sound) {
    a.goal = vec(sound.at);
    a.charge = 1;
  }
  if (m.openT > 0) {
    m.openT -= dt;
    return { goal: null, speed: 0, hunts: true, touches: false, open: true };
  }
  a.charge = Math.max(0, a.charge - dt / YOBIGOE.sureSec);
  if (a.charge <= 0 || !a.goal)
    return { goal: stroll(g), speed: YOBIGOE.wander, hunts: false, touches: false, open: false };
  const touches = flat(a.goal, g.p) < YOBIGOE.touch;
  const there = flat(a, a.goal) < YOBIGOE.arrive && sameFloor(a, a.goal);
  if (there) {
    if (a.charge > YOBIGOE.arrived && flat(a, g.p) > YOBIGOE.alone) m.openT = YOBIGOE.listenSec;
    a.charge = Math.min(a.charge, YOBIGOE.arrived);
  }
  return { goal: a.goal, speed: there ? 0 : YOBIGOE.speed, hunts: true, touches, open: false };
}

interface Light {
  at: Vec;
  from: 'player' | 'lamp' | 'candles';
  room: string | null; // of the lamp
}
// what the lights look like from where it stands: the torch, a shot's flash, a lit room, the altar's candles
function brightest(g: Game): Light | null {
  const a = g.anomaly;
  const p = g.p;
  const eye = above(a, ANOMALY.tall * 0.9);
  const inRoom = roomAt(g.school, p.x, p.z, p.y);
  const lit = p.torch || (inRoom !== null && !!g.lit[inRoom]);
  const far = lit ? HIKUI.sight : mindOf(g).flashT > 0 ? HIKUI.flashSight : HIKUI.nearDark;
  const d = flat(a, p);
  let best = d <= far && sameFloor(a, p) && sees(g.school, eye, eyeOf(p)) ? d : Infinity;
  let light: Light | null = best < Infinity ? { at: vec(p), from: 'player', room: null } : null;
  for (const r of g.school.rooms) {
    if (!g.lit[r.id]) continue;
    const at = { x: (r.x0 + r.x1) / 2, y: r.level * 3.6, z: (r.z0 + r.z1) / 2 };
    const pull = earshot(at, a) * HIKUI.lampPull;
    if (pull >= best || pull > HIKUI.sight * HIKUI.lampPull) continue;
    best = pull;
    light = { at, from: 'lamp', room: r.id };
  }
  if (g.altar?.candles) {
    const pull = earshot(g.altar, a) * HIKUI.lampPull;
    if (pull < best && pull <= HIKUI.sight * HIKUI.lampPull) light = { at: vec(g.altar), from: 'candles', room: null };
  }
  return light;
}
function burn(g: Game, room: string): void {
  g.lit[room] = false;
  mindOf(g).burnt.add(room);
  for (const s of g.props) if (s.kind === 'switch' && s.room === room) s.done = true;
  g.emit({ type: 'eaten', at: vec(g.anomaly), room });
  g.emit({ type: 'lamp', room, on: false });
}
// Drawn to light. Eats the lamps, and grows on them. Whoever stands in the dark is not there for it.
// Open: while it eats.
function hikui(g: Game, dt: number): Plan {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  const speed = HIKUI.speed + HIKUI.speedEaten * a.charge;
  const light = brightest(g);
  if (light) {
    a.goal = light.at;
    m.seenT = 0;
  } else m.seenT += dt;
  const bait = light && light.from !== 'player' ? light : null;
  const reached = bait?.room ? roomAt(g.school, a.x, a.z, a.y) === bait.room : !!bait && sameFloor(a, bait.at);
  const eats = bait !== null && reached && flat(a, bait.at) < HIKUI.eatReach;
  m.eatT = eats ? m.eatT + dt : 0;
  if (bait && m.eatT >= HIKUI.eatSec) {
    m.eatT = 0;
    a.charge = Math.min(1, a.charge + HIKUI.bite);
    if (bait.room) burn(g, bait.room);
    else snuff(g);
  }
  const near = light?.from === 'player';
  if (m.seenT > HIKUI.memory || !a.goal)
    return { goal: stroll(g), speed: HIKUI.wander, hunts: false, touches: near, open: false };
  return { goal: a.goal, speed: eats ? 0 : speed, hunts: bait === null, touches: near, open: eats };
}

export const RULES: Record<KindId, (g: Game, dt: number) => Plan> = { mikaeri, yobigoe, hikui };
