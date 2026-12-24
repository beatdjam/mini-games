// Holds the church without a screen. `care` false: it stands at the front and fights for itself.
import { CHURCH_Z, HOME } from '../../src/data/field.ts';
import { roll } from '../../src/logic/dice.ts';
import { angDiff } from '../../src/logic/math.ts';
import type { Controls, Enemy, Game } from '../../src/logic/types.ts';
import { type BotMind, bracing, faced, head } from './beachBot.ts';

export function churchBot(g: Game, mind: BotMind, skill: number): Controls {
  const m = g.mech;
  const { care } = mind;
  const c: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: false, dash: false, aim: null };
  mind.n++;
  const every2 = mind.n % 2 === 0;
  const yawTo = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const enemies = g.enemies.filter(e => e.hp > 0);
  let tx = 0;
  let tz = CHURCH_Z - 7;
  const go = (): void => {
    const gx = tx - m.x;
    const gz = tz - m.z;
    const l = Math.hypot(gx, gz);
    if (l > 0.7) head(c, gx, gz, l);
  };
  const w = g.night.walker;
  if (m.loaded && w) {
    c.guard = true;
    c.yaw = yawTo(w.x, w.z);
    if (Math.abs(angDiff(m.yaw, c.yaw)) < 0.2) c.fire = every2;
    return c;
  }
  if (w && w.st === 'aim' && care) {
    const dx = w.x - w.tx;
    const dz = w.z - w.tz;
    const l = Math.hypot(dx, dz);
    c.guard = true;
    c.yaw = yawTo(w.x, w.z);
    tx = w.tx + (dx / l) * 17;
    tz = w.tz + (dz / l) * 17;
    go();
    return c;
  }
  const ram = enemies.filter(e => e.kind === 'ram').sort((a, b) => b.z - a.z)[0];
  const ramD = ram ? Math.hypot(ram.x - m.x, ram.z - m.z) : 99;
  if (ram && m.press >= 22 && care) {
    c.guard = true;
    c.yaw = yawTo(ram.x, ram.z);
    if (ramD < 9 + 0.2 * m.press) {
      if (Math.abs(angDiff(m.yaw, c.yaw)) < 0.15) c.fire = every2;
    } else if (ramD < 26) {
      tx = ram.x;
      tz = ram.z;
      go();
    }
    if (ramD < 26) return c;
  } else if (ram && care && ramD < 17) {
    // not enough pressure yet: hold it with the shield
    const l = Math.hypot(ram.x, HOME.z - ram.z);
    c.guard = true;
    c.yaw = yawTo(ram.x, ram.z);
    tx = ram.x + (-ram.x / l) * 2.8;
    tz = ram.z + ((HOME.z - ram.z) / l) * 2.8;
    go();
    return c;
  }
  const seen = enemies
    .filter(e => e.kind !== 'ram')
    .map(e => ({ e, d: Math.hypot(e.x - m.x, e.z - m.z) }))
    .sort((a, b) => a.d - b.d);
  const fetching = g.night.part === 2;
  const o = g.objective;
  if (fetching && care && o?.home?.left) {
    tx = o.x;
    tz = o.z - 5;
    if (seen[0]) {
      const ax = seen[0].e.x - o.x;
      const az = seen[0].e.z - o.z;
      const l = Math.hypot(ax, az) || 1;
      tx = o.x + (ax / l) * 5;
      tz = o.z + (az / l) * 5;
    }
  }
  let sx = 0;
  let sz = 0;
  for (const { e, d } of seen)
    if (e.kind === 'grunt' && d < 36) {
      sx += (e.x - m.x) / d;
      sz += (e.z - m.z) / d;
    }
  const mid = sx || sz ? Math.atan2(-sx, -sz) : 0;
  if (care && (sx || sz) && !fetching) {
    const l = Math.hypot(sx, sz);
    tx = (sx / l) * 6;
    tz = CHURCH_Z - 1 + (sz / l) * 6.5;
  }
  if (!care) {
    tx = 0;
    tz = CHURCH_Z - 20;
  }
  if (mind.act === null || g.t > mind.act) {
    mind.act = g.t + 0.4;
    if (seen[0] && seen[0].d < 30) roll();
  }
  const hound = seen.find(q => q.e.kind === 'hound' && q.d < 24);
  const target: Enemy | null = hound ? hound.e : !bracing(g, skill) && seen[0] ? seen[0].e : null;
  if (target) {
    c.yaw = yawTo(target.x, target.z);
    c.fire = Math.abs(angDiff(m.yaw, c.yaw)) < 0.25;
    roll();
    c.aim = target;
  } else if (g.bullets.some(b => !b.ours) || seen.length) {
    c.guard = true;
    c.yaw = mid;
    if (m.press >= 99 && g.night.dark <= 0.5 && roll() < 0.06) c.fire = every2;
    if (m.press >= 100 && m.over > 1.3) c.fire = every2;
  }
  go();
  c.aim = faced(g) ?? c.aim;
  return c;
}
