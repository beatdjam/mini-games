// The player's body and hands
import { clamp } from '@engine/core/index.ts';
import { AMMO } from '../data/ids.ts';
import { BELL, BODY, GUN, MOVE, START_ROUNDS, STEPS, TAINT } from '../data/tune.ts';
import type { School } from '../data/school/types.ts';
import { vec } from './geom.ts';
import { endReload, startReload, updateSpread, updateTrigger } from './gun.ts';
import { makeNoise, mindOf } from './mind.ts';
import { bellAnswer, hearBell } from './notebook.ts';
import { updateChant } from './seal.ts';
import { moveBody, spotVec } from './space.ts';
import { addTaint } from './state.ts';
import type { Controls, Game, Player } from './types.ts';
import { updateUse } from './use.ts';

export function newPlayer(school: School): Player {
  const reserve = { ...START_ROUNDS };
  reserve.ball -= GUN.mag;
  return {
    ...spotVec(school, school.start),
    yaw: school.start.yaw,
    ...{ pitch: 0, vx: 0, vz: 0, hp: MOVE.hp, crouch: 0, aim: 0, sprinting: false, torch: true },
    ...{ doing: 'none', doT: 0, doFor: 0, ammo: 'ball', mag: GUN.mag, reserve, nextAmmo: 'ball', spread: GUN.hip },
    ...{ bandages: MOVE.bandages, bellT: 99, hurtT: 99, kick: { up: 0, side: 0 } },
  };
}
const toward = (v: number, to: number, step: number): number => v + clamp(to - v, -step, step);

function move(g: Game, c: Controls, dt: number): void {
  const p = g.p;
  const m = mindOf(g);
  const len = Math.hypot(c.mx, c.mz);
  const k = len > 1 ? 1 / len : 1;
  const held = p.doing === 'use' || p.doing === 'chant' || p.doing === 'stagger';
  const busy = p.doing === 'reload' || p.doing === 'heal';
  p.sprinting = c.sprint && c.mz > 0.5 && !c.crouch && !c.aim && !c.fire && !held && !busy;
  p.crouch = toward(p.crouch, c.crouch ? 1 : 0, dt / MOVE.downSec);
  p.aim = toward(p.aim, c.aim && !held && !busy ? 1 : 0, dt / MOVE.aimSec);
  let speed = p.sprinting ? MOVE.sprint : MOVE.walk + (MOVE.crouch - MOVE.walk) * p.crouch;
  if (held) speed = 0;
  if (busy) speed *= MOVE.busy;
  if (!p.sprinting && c.mz < 0.5) speed *= MOVE.back;
  speed *= 1 + (MOVE.aimed - 1) * p.aim;
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  const wx = (c.mx * cos - c.mz * sin) * k * speed;
  const wz = (-c.mx * sin - c.mz * cos) * k * speed;
  const ease = Math.min(1, MOVE.accel * dt);
  p.vx += (wx - p.vx) * ease;
  p.vz += (wz - p.vz) * ease;
  const x = p.x;
  const z = p.z;
  moveBody(g.school, p, (p.vx + m.pushX) * dt, (p.vz + m.pushZ) * dt, BODY.r);
  const slow = Math.max(0, 1 - MOVE.pushDecay * dt);
  m.pushX *= slow;
  m.pushZ *= slow;
  const walked = Math.min(Math.hypot(p.x - x, p.z - z), Math.hypot(p.vx, p.vz) * dt);
  m.stride += walked;
  const [stride, loud] = p.sprinting
    ? [STEPS.strideSprint, STEPS.sprint]
    : p.crouch > 0.5
      ? [STEPS.strideCrouch, STEPS.crouch]
      : [STEPS.strideWalk, STEPS.walk];
  if (m.stride < stride) return;
  m.stride = 0;
  m.sounds.push({ at: vec(p), loud, byPlayer: true, what: 'step' });
  g.emit({ type: 'step', at: vec(p), loud });
}
function hands(g: Game, c: Controls, dt: number): void {
  const p = g.p;
  if (c.light) {
    p.torch = !p.torch;
    g.emit({ type: 'torch', on: p.torch });
  }
  if (c.bell && p.bellT >= BELL.wait && p.doing !== 'chant' && p.doing !== 'stagger') {
    p.bellT = 0;
    makeNoise(g, p, BELL.loud, 'bell');
    addTaint(g, TAINT.bell);
    hearBell(g, p);
    g.emit({ type: 'bell', answer: bellAnswer(g, p) });
  }
  if (c.ammo && AMMO.includes(c.ammo)) startReload(g, c.ammo);
  else if (c.reload) startReload(g, p.ammo);
  if (c.heal && p.doing === 'none' && p.bandages > 0 && p.hp < MOVE.hp) {
    p.doing = 'heal';
    p.doT = 0;
    p.doFor = MOVE.healSec;
  }
  if (p.doing !== 'reload' && p.doing !== 'heal' && p.doing !== 'stagger') return;
  p.doT += dt;
  if (p.doT < p.doFor) return;
  if (p.doing === 'reload') endReload(g);
  else if (p.doing === 'heal') {
    p.bandages--;
    p.hp = Math.min(MOVE.hp, p.hp + MOVE.heal);
    p.doing = 'none';
    g.emit({ type: 'healed' });
  } else p.doing = 'none';
}
export function updatePlayer(g: Game, c: Controls, dt: number): void {
  const p = g.p;
  const m = mindOf(g);
  p.kick = { up: 0, side: 0 };
  p.yaw = c.yaw;
  p.pitch = clamp(c.pitch, -MOVE.pitchMax, MOVE.pitchMax);
  p.bellT += dt;
  p.hurtT += dt;
  m.blinkT = Math.max(0, m.blinkT - dt);
  hands(g, c, dt);
  const was = p.doing === 'chant';
  const chants = updateChant(g, c, dt);
  if (chants !== was) g.emit({ type: 'chant', on: chants });
  if (!chants) updateUse(g, c, dt);
  move(g, c, dt);
  updateSpread(g, dt);
  updateTrigger(g, c);
}
