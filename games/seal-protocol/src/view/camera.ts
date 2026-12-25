// The eye behind the right shoulder. The turn of the head is never smoothed (a lag there makes people sick); only the
// distance, the height and the width of the view glide from one stance to another. Walls and ceilings push it forward.
import { clamp } from '@engine/core/index.ts';
import type * as THREE from 'three';
import type { School } from '../data/school/types.ts';
import { ray } from '../logic/space.ts';
import type { Game, GameEvent, Vec } from '../logic/types.ts';

interface Stance {
  side: number; // m to the right of the player
  up: number; // m above the feet
  back: number; // m behind
  fov: number; // degrees, top to bottom
}
const WALK: Stance = { side: 0.46, up: 1.56, back: 1.7, fov: 62 };
const RUN: Stance = { side: 0.4, up: 1.52, back: 2.05, fov: 68 };
const AIM: Stance = { side: 0.5, up: 1.56, back: 1.12, fov: 47 };
const DOWN: Stance = { side: 0.46, up: 1.02, back: 1.45, fov: 60 };
const DOWN_AIM: Stance = { side: 0.48, up: 1.03, back: 1.05, fov: 47 };
const GLIDE = 9; // 1/s: how fast one stance becomes another
const GLIDE_AIM = 16;
const STAIRS = 14; // 1/s: the height follows the feet, so that steps do not shake the view
const GAP = 0.16; // m kept from a wall
const EASE_OUT = 5; // 1/s: how fast it falls back once the wall is gone. It comes forward at once
const BODY_NEAR = 0.52; // m: nearer than this the player's own back would fill the screen

const KICK = 0.004; // rad: a round, on top of the rifle's own climb (Player.kick)
const KICK_MAX = 0.016;
const KICK_FADE = 13; // 1/s
const HURT_ROLL = 0.045; // rad
const HURT_FADE = 4.5;
const DREAD_SWAY = 0.0045; // rad, with the anomaly next to the player
const DREAD_ROLL = 0.009;

export interface Look {
  yaw: number;
  pitch: number;
}
export interface Rig {
  place: (g: Game, look: Look, dread: number, dt: number) => void;
  on: (e: GameEvent) => void;
  snap: () => void; // the next frame jumps to its place
  tooNear: () => boolean; // the player's figure is in the way
}
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mixStance = (a: Stance, b: Stance, k: number): Stance => ({
  side: mix(a.side, b.side, k),
  up: mix(a.up, b.up, k),
  back: mix(a.back, b.back, k),
  fov: mix(a.fov, b.fov, k),
});
const follow = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export function createRig(camera: THREE.PerspectiveCamera): Rig {
  let now = { ...WALK };
  let back = WALK.back; // after the walls
  let side = WALK.side;
  let feet = 0;
  let jump = true;
  let kick = 0;
  let kickSide = 0;
  let hurt = 0;
  let t = 0;
  function wanted(g: Game): Stance {
    const { p } = g;
    const moving = Math.hypot(p.vx, p.vz);
    const run = p.sprinting ? clamp((moving - 3) / 1.6, 0, 1) : 0;
    const up = mixStance(mixStance(WALK, RUN, run), AIM, p.aim);
    return mixStance(up, mixStance(DOWN, DOWN_AIM, p.aim), p.crouch);
  }
  // how far the eye can go from `from` along `dir` before a wall
  const room = (school: School, from: Vec, dir: Vec, far: number): number =>
    Math.max(0, ray(school, from, dir, far + GAP).d - GAP);
  return {
    place(g, look, dread, dt) {
      t += dt;
      const { p } = g;
      const goal = wanted(g);
      const k = jump ? 1 : follow(p.aim > 0.02 ? GLIDE_AIM : GLIDE, dt);
      now = mixStance(now, goal, k);
      feet = jump || Math.abs(p.y - feet) > 1 ? p.y : mix(feet, p.y, follow(STAIRS, dt));

      const cos = Math.cos(look.pitch);
      const forward = { x: -Math.sin(look.yaw) * cos, y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * cos };
      const right = { x: Math.cos(look.yaw), y: 0, z: -Math.sin(look.yaw) };
      const neck = { x: p.x, y: feet + now.up, z: p.z };
      const sideRoom = room(g.school, neck, right, now.side);
      side = sideRoom < side || jump ? Math.min(sideRoom, now.side) : mix(side, sideRoom, follow(EASE_OUT, dt));
      const shoulder = { x: neck.x + right.x * side, y: neck.y, z: neck.z + right.z * side };
      const behind = { x: -forward.x, y: -forward.y, z: -forward.z };
      const backRoom = room(g.school, shoulder, behind, now.back);
      back = backRoom < back || jump ? Math.min(backRoom, now.back) : mix(back, backRoom, follow(EASE_OUT, dt));
      jump = false;

      camera.position.set(shoulder.x + behind.x * back, shoulder.y + behind.y * back, shoulder.z + behind.z * back);
      kick *= Math.exp(-KICK_FADE * dt);
      kickSide *= Math.exp(-KICK_FADE * dt);
      hurt *= Math.exp(-HURT_FADE * dt);
      const sway = dread * dread;
      camera.rotation.order = 'YXZ';
      camera.rotation.set(
        look.pitch + kick + sway * DREAD_SWAY * (Math.sin(t * 7.3) + Math.sin(t * 11.9) * 0.6),
        look.yaw + kickSide + sway * DREAD_SWAY * Math.sin(t * 6.1 + 1.3),
        hurt * HURT_ROLL + sway * DREAD_ROLL * Math.sin(t * 2.7),
      );
      if (Math.abs(camera.fov - now.fov) > 0.01) {
        camera.fov = now.fov;
        camera.updateProjectionMatrix();
      }
    },
    on(e) {
      if (e.type === 'shot') {
        kick = Math.min(KICK_MAX, kick + KICK);
        kickSide += (Math.sin(t * 91) * KICK) / 3;
      }
      if (e.type === 'hurt') hurt = (Math.sin(t * 53) > 0 ? 1 : -1) * Math.min(1, 0.4 + e.damage / 40);
    },
    snap() {
      jump = true;
    },
    tooNear: () => Math.hypot(back, side) < BODY_NEAR,
  };
}
