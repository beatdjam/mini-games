// The one line at the bottom that says what to do right now, and with which key.
import { CANNON, PRESSURE, RETURN, WALKER } from '../../data/tune.ts';
import { chargeReach } from '../../logic/charge.ts';
import type { Game } from '../../logic/types.ts';
import { toLine } from '../../logic/walker.ts';

export interface Prompt {
  keys?: 'holdShift' | 'letShift' | 'click' | 'shiftClick' | 'dash'; // do.<keys>
  ask: string; // ask.<ask>
  now: boolean; // act at once: large and beating
}
const LET_GO_HINTS = 5; // the hint to let the shield go stops after this many returns

function forSappers(g: Game, up: boolean): Prompt | null {
  if (!g.blowing) return null;
  if (!g.blowing.lit) return { keys: 'click', ask: 'sweep', now: true };
  return up ? { ask: 'keepWall', now: false } : { keys: 'holdShift', ask: 'toWall', now: true };
}
function forBigGuns(g: Game, up: boolean): Prompt | null {
  const { walker } = g.night;
  if (g.gun.st === 'catch') return { ask: 'endure', now: false };
  if (g.mech.shell)
    return {
      keys: 'letShift',
      ask: g.mission === 'church' ? 'sendBack' : g.mission === 'beach' ? 'sendBackGate' : 'sendBackGun',
      now: true,
    };
  if (walker?.st === 'aim') {
    if (toLine(g, walker).off >= WALKER.line) return { ask: 'toLine', now: true };
    return up ? { ask: 'keepCatch', now: false } : { keys: 'holdShift', ask: 'raise', now: true };
  }
  const cannon = g.march?.cannons.find(o => o.st === 'aim');
  if (cannon) {
    if (toLine(g, cannon).off >= CANNON.line) return { ask: 'toLine', now: true };
    return up ? { ask: 'keepCatch', now: false } : { keys: 'holdShift', ask: 'raise', now: true };
  }
  if (g.mission === 'drill' && g.gun.st === 'cracked') return null;
  if (g.gun.st === 'cracked') {
    const { need = 0, x, z } = g.objective ?? { x: 0, z: 0 };
    const near = Math.hypot(x - g.mech.x, z - g.mech.z) < chargeReach(g.mech.press) + 2;
    return near && g.mech.press >= need ? { keys: up ? 'click' : 'shiftClick', ask: 'crack', now: true } : null;
  }
  if (g.gun.st !== 'aim') return null;
  return up
    ? { ask: g.mission === 'drill' ? 'keepCatch' : 'keepGate', now: false }
    : { keys: 'holdShift', ask: 'raise', now: true };
}
function forRam(g: Game, up: boolean): Prompt | null {
  const m = g.mech;
  const ram = g.objective?.alt;
  if (!ram || (ram.key !== 'ramReady' && ram.key !== 'ramWait')) return null;
  const d = Math.hypot(ram.x - m.x, ram.z - m.z);
  if (m.press >= PRESSURE.minCharge && d < chargeReach(m.press) + 2)
    return { keys: up ? 'click' : 'shiftClick', ask: 'ram', now: true };
  return up && d < 4 ? { ask: 'ramHold', now: false } : null;
}
function forSalvo(g: Game, up: boolean, returns: number): Prompt | null {
  const { salvo, mech: m } = g;
  if (salvo.st !== 'rest') return up || m.broken > 0 ? null : { keys: 'holdShift', ask: 'take', now: true };
  const nestFires = g.enemies.some(e => e.kind === 'nest' && e.firing);
  if (salvo.t <= 0.15 || !up || m.took <= 6 || returns >= LET_GO_HINTS || nestFires) return null;
  return { keys: 'letShift', ask: 'letGo', now: true };
}
// The drill asks only for what the lesson is about.
function forLesson(g: Game, up: boolean): Prompt | null {
  const m = g.mech;
  const shieldFirst: Prompt = { keys: 'holdShift', ask: 'first', now: false };
  if (g.lesson.n === 1) return up ? { ask: 'fill', now: false } : { ...shieldFirst, now: true };
  if (g.lesson.n === 2) {
    if (!up) return shieldFirst;
    return m.took > RETURN.fullAt / 2 ? { keys: 'letShift', ask: 'letGo', now: true } : { ask: 'fill', now: false };
  }
  if (g.lesson.n !== 3 || m.charge) return null;
  const { need = 0, z } = g.objective ?? { z: m.z };
  if (m.press < need) return up ? { ask: 'fill', now: false } : shieldFirst;
  if (Math.hypot(m.x, z - m.z) > chargeReach(m.press) + 1) return { ask: 'toCrack', now: false };
  return { keys: up ? 'click' : 'shiftClick', ask: 'crack', now: true };
}
// `returns`: how many times the player has thrown fire back so far
export function promptFor(g: Game, returns: number): Prompt | null {
  const m = g.mech;
  const up = m.guard > 0.5;
  if (g.mission === 'drill') return forBigGuns(g, up) ?? forLesson(g, up);
  const urgent = forSappers(g, up) ?? forBigGuns(g, up) ?? forRam(g, up) ?? forSalvo(g, up, returns);
  if (urgent) return urgent;
  if (g.mission === 'beach' && g.zone === 0 && !g.flags.raised) return { keys: 'holdShift', ask: 'first', now: false };
  const o = g.objective;
  const inReach = !!o && Math.hypot(o.x - m.x, o.z - m.z) < chargeReach(m.press) + 1;
  if (o?.need && o.need < 100 && m.press >= o.need && inReach) return { keys: 'click', ask: 'break', now: true };
  const inCircle = g.zones.some(z => z.t > 0 && Math.hypot(z.x - m.x, z.z - m.z) < z.r + 1);
  return m.press < 100 && inCircle ? { keys: 'dash', ask: 'circle', now: false } : null;
}
