// Four men run to the wall and set charges with their backs to the fight. Only they can do it, and every one lost
// slows it. The charges open the wall; the shield takes the blast for the squad, and that pressure clears the far side.
import { AREAS } from '../data/areas.ts';
import { PRESSURE, SAPPERS } from '../data/tune.ts';
import { alive, hurtMan, hurtMech, say, spawnEnemy } from './combat.ts';
import { between, roll } from './dice.ts';
import { angDiff, clamp, yawTo } from './math.ts';
import type { Blowing, Game, Man, SapperJob, Wall } from './types.ts';
import { nextWall, secure, slowDown } from './walls.ts';
import { houndWave } from './waves.ts';

const THICK = 80; // a part that needs more than this takes thickSec

function startJob(g: Game, w: Wall): void {
  const m = g.mech;
  const part = w.parts.reduce((a, b) => (Math.abs(a.cx - m.x) < Math.abs(b.cx - m.x) ? a : b));
  const ready = g.march ? true : w.id === 1 ? g.zoneT > 5 : g.flags.innerWall;
  if (!ready || w.parts.some(p => p.fuse >= 1) || Math.hypot(part.cx - m.x, w.z - m.z) >= SAPPERS.near) return;
  g.sappers = { wall: w, part, nextWave: 0.6, side: roll() < 0.5 ? -1 : 1, waves: 0 };
  g.emit('sapStart', { wall: w, part });
  say(g, 'sergeant', w.id === 1 ? 'sapStart' : 'sapAgain', 3.4, true);
}
// fills the team up to four, from whoever stands nearest to the crack
function fillTeam(g: Game, job: SapperJob): Man[] {
  const men = alive(g);
  const far = (m: Man): number => Math.hypot(m.x - job.part.cx, m.z - job.wall.z);
  let team = men.filter(m => m.task === 'plant');
  while (team.length < Math.min(SAPPERS.men, men.length)) {
    const next = men.filter(m => m.task !== 'plant').sort((a, b) => far(a) - far(b))[0];
    const taken = team;
    next.task = 'plant';
    next.spot = [0, 1, 2, 3].find(i => !taken.some(m => m.spot === i)) ?? 0;
    team = men.filter(m => m.task === 'plant');
  }
  return team;
}
function siege(g: Game, job: SapperJob): void {
  job.nextWave = 5.4;
  job.waves++;
  const { side, part, wall } = job;
  job.side *= -1;
  const n = wall.id === 1 && job.waves === 1 ? 2 : 3;
  const reach = Math.min(23, AREAS[g.mission].half + 1);
  for (let i = 0; i < n; i++) {
    const x = clamp(part.cx + side * between(15, 22), -reach, reach);
    const z = wall.z + between(11, 24);
    const drop = { t: 0.7 + i * 0.12, sec: 0.7, fromX: x + side * 3, fromZ: z + between(-2, 2), height: 0.5 };
    spawnEnemy(g, 'grunt', x, z, { gx: x, gz: z, drop, siege: side, cd: between(0.9, 1.6) });
  }
  if (job.waves % 3 === 2 && !g.march) houndWave(g, 2, side);
  g.emit('siege', { side, x: part.cx + side * 18, z: wall.z + 17 });
}
export function stepSappers(g: Game, dt: number): void {
  const w = nextWall(g);
  if (g.blowing || !w || w.opens !== 'sappers' || g.phase !== 'play' || g.cut) {
    g.sappers = null;
    return;
  }
  const job = g.sappers;
  if (!job) {
    startJob(g, w);
    return;
  }
  const { part } = job;
  const team = fillTeam(g, job);
  const atWork = team.filter(m => m.z < w.z + 3.4 && Math.abs(m.x - part.cx) < 5).length;
  const sec = part.need > THICK ? SAPPERS.thickSec : SAPPERS.sec;
  part.fuse = Math.min(1, part.fuse + (dt * atWork) / SAPPERS.men / sec);
  job.nextWave -= dt;
  if (job.nextWave <= 0 && g.enemies.length < 22) siege(g, job);
  if (part.fuse < 1) return;
  for (const m of team) m.task = 'follow';
  g.sappers = null;
  g.blowing = { wall: w, part, t: 0, lit: true };
  g.emit('sapDone', { wall: w, part });
  say(g, 'sergeant', 'fuse', 2.4, true);
}

function blowUp(g: Game, b: Blowing): void {
  const m = g.mech;
  const { wall: w, part: p } = b;
  b.lit = false;
  b.t = 0;
  p.alive = false;
  w.gap = p;
  g.emit('wall', { wall: w, part: p });
  slowDown(g, 0.25, 0.35);
  const d = Math.hypot(m.x - p.cx, m.z - w.z);
  const taken = m.guard > 0.6 && d < 26 && Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, p.cx, w.z))) < 0.8;
  if (taken) {
    m.press = Math.min(99, m.press + PRESSURE.blast);
    m.push = 14;
    g.emit('blastTaken', { n: PRESSURE.blast });
  } else {
    if (d < 15) hurtMech(g, 22, p.cx, w.z);
    for (const q of alive(g)) if (Math.hypot(q.x - p.cx, q.z - w.z) < 13) hurtMan(g, q, 24);
  }
  for (const e of g.enemies) if (e.kind === 'nest' && Math.abs(e.z - w.z) < 9) e.doom = g.t + between(1.5, 4);
  for (let i = 0; i < (w.id === 1 ? 5 : 7); i++) {
    const x = p.cx + between(-4.5, 4.5);
    const z = w.z - between(7, 15);
    const gx = p.cx + between(-4, 4);
    const gz = w.z - between(6, 13);
    spawnEnemy(g, 'grunt', x, z, { gx, gz, hold: 7, cd: between(0.7, 1.8) });
  }
}
export function stepBlowing(g: Game, dt: number): void {
  const b = g.blowing;
  if (!b) return;
  b.t += dt;
  if (b.lit) {
    if (b.t > SAPPERS.fuseSec) blowUp(g, b);
    return;
  }
  const { z } = b.wall;
  const left = g.enemies.some(e => e.hp > 0 && e.kind === 'grunt' && e.z < z && e.z > z - 22);
  if (g.mech.z >= z - 1.5 && (left || b.t <= 1.2) && b.t <= 14) return;
  g.blowing = null;
  secure(g, b.wall, b.part);
}
