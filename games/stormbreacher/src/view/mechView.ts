// The player's mech and its shield.
import * as THREE from 'three';
import { t } from '@engine/core/index.ts';
import { alive } from '../logic/combat.ts';
import { angDiff, clamp, damp, lerp, smooth } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import type { Game } from '../logic/types.ts';
import { atLeast, type Ctx } from './ctx.ts';
import { assaultShield } from './assaultShield.ts';
import { poseMech } from './models.ts';
import { playerMech } from './playerMech.ts';

const WRITE_FROM = 9.2; // s after the gate falls: the truce is on the radio and the shield stands
export interface MechView {
  draw: (c: Ctx, dt: number) => void;
}
export function createMechView(c: Ctx): MechView {
  const { scene } = c.stage;
  const body = playerMech(c.mats.hero, c.mats.glow);
  const plate = assaultShield(c.mats.shield, c.mats.glow);
  // the shield's glow on what is around it
  const lamp = new THREE.PointLight(0xffa860, 0, 26, 2);
  scene.add(body.root, lamp);
  body.body.add(plate.root);
  plate.root.rotation.order = 'YXZ';
  let hipYaw: number | null = null;
  let roll = 0;
  let stepWas = 0;

  // the legs go where it walks, up to what the hips allow; backwards they walk backwards
  function hips(ctx: Ctx, up: number, dt: number): number {
    const m = ctx.g.mech;
    const moving = Math.hypot(m.vx, m.vz) > 0.6 ? Math.atan2(-m.vx, -m.vz) : m.yaw;
    let twist = angDiff(m.yaw, moving);
    if (Math.abs(twist) > 1.7) twist = angDiff(0, twist + Math.PI);
    const want = m.yaw + clamp(twist, -0.9, 0.9) * (1 - up * 0.6);
    hipYaw = hipYaw === null ? want : hipYaw + angDiff(hipYaw, want) * Math.min(1, dt * 9);
    return hipYaw;
  }
  function drawBody(ctx: Ctx, up: number, dt: number): void {
    const m = ctx.g.mech;
    const charging = !!m.charge || ctx.g.gun.st === 'fly';
    const dashing = m.dashT > 0 || charging;
    const speed = Math.hypot(m.vx, m.vz);
    const side = m.vx * Math.cos(m.yaw) - m.vz * Math.sin(m.yaw);
    roll = damp(roll, clamp(-side * 0.012, -0.14, 0.14), 7, dt);
    body.root.position.set(m.x, m.y, m.z);
    poseMech(body, dt, dashing ? 0 : m.vx, dashing ? 0 : m.vz, hips(ctx, up, dt), m.yaw, {
      lean: up * 0.1 + (charging ? 0.36 : dashing ? 0.2 : 0) + speed * 0.007,
      roll,
      boost: charging ? 1.5 : m.dashT > 0 ? 1.2 : 0,
      crouch: up * 0.42 + m.push * 0.012,
      lift: dashing ? 0.35 : 0,
      dash: dashing ? 1.3 : 0,
    });
    const foot = Math.floor(body.phase * 2);
    if (foot !== stepWas && speed > 1.5 && !dashing) {
      stepWas = foot;
      ctx.sound.step();
      atLeast(ctx, 0.045);
      ctx.fx.dust(m.x + lookBetween(-0.8, 0.8), m.z, 0.6, { a: 0.2 });
    }
    const [left, right] = body.arms;
    right.rotation.x = -ctx.pitch * 0.8 * (1 - up) - up * 0.5;
    left.rotation.x = lerp(0.15, 0.55, up);
    left.rotation.y = -up * 0.75;
  }
  // carried folded on the left, thrown forward to guard
  function drawShield(ctx: Ctx, up: number, critical: boolean): void {
    const m = ctx.g.mech;
    const { block } = ctx.feel;
    const tremble = critical ? lookBetween(-0.03, 0.03) : 0;
    const x = lerp(-2.35, 0, up) + tremble;
    const y = lerp(-0.25, 0.1, up) + tremble;
    const z = lerp(-0.15, -2.05, up) + block * 0.16;
    const cos = Math.cos(m.yaw);
    const sin = Math.sin(m.yaw);
    plate.root.position.set(x * cos + z * sin, y, -x * sin + z * cos);
    plate.root.rotation.set(
      lerp(0.06, -0.05 - block * 0.03, up),
      m.yaw + lerp(1.32, 0, up),
      lerp(0.1, 0, up) + tremble,
    );
    plate.root.scale.setScalar(m.broken > 0 ? 0.94 : 1);
    for (const w of plate.wings) w.w.rotation.y = -w.s * lerp(2.75, 0.24, smooth(0.25, 1, up));
    // it heats up with the pressure, and the lamps on its back count it
    const k = m.press / 100;
    const beat = Math.sin(ctx.t * 45);
    const heat = k * k * 1.15 + block * 0.35 + (critical ? 0.5 + 0.5 * beat : 0);
    plate.hm.color.setRGB(heat * 2.6, heat * heat * 1.1, heat * heat * heat * 0.5);
    plate.sm.forEach((lampMat, i) => {
      const lit = k * plate.sm.length > i ? (critical ? 3 + 3 * beat : 2.4) : 0;
      const [green, blue] = critical ? [1.2, 0.9] : [0.62, 0.14];
      lampMat.color.setRGB(0.02 + lit * 1.5, 0.015 + lit * green, 0.01 + lit * blue);
    });
    ctx.mats.shield.userData.flash.value = block * 0.045;
    ctx.mats.hero.userData.flash.value = ctx.feel.hurt * 0.1;
  }
  function drawLight(ctx: Ctx, up: number, critical: boolean): void {
    const { g, fx, dark } = ctx;
    const m = g.mech;
    const k = m.press / 100;
    const ahead = { x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) };
    const cos = Math.cos(m.yaw);
    const sin = Math.sin(m.yaw);
    lamp.position.set(m.x + ahead.x * 0.2, m.y + 3 + (dark > 0.3 ? 2.4 : 0), m.z + ahead.z * 0.2);
    lamp.intensity = up * k * k * 5 + (critical ? 2 : 0) + dark * (1.2 + k * 11 + ctx.feel.block * 5);
    lamp.distance = 26 + dark * (6 + m.press * 0.42);
    if (critical && up > 0.5 && lookRoll() < 0.5)
      fx.spark(
        m.x + ahead.x * 2 + lookBetween(-2, 2) * cos,
        m.y + lookBetween(1, 5),
        m.z + ahead.z * 2,
        lookBetween(-5, 5),
        lookBetween(3, 10),
        lookBetween(-3, 6),
        { w: 0.04 },
      );
    if (m.broken > 0 && lookRoll() < 0.3) fx.smoke(m.x - cos * 2.2, m.y + 3.5, m.z + sin * 2.2, 0.5, { a: 0.35 });
    if (m.hp < 35 && lookRoll() < 0.2) fx.smoke(m.x + lookBetween(-0.6, 0.6), m.y + 4.4, m.z + 0.9, 0.5, { a: 0.5 });
  }
  // the men who are there write their own, then the sergeant writes the others
  function writeNames(g: Game): void {
    const men = alive(g).map(m => m.name);
    const fallen = [...new Set([...g.gone, ...g.fallen])].filter(id => !men.includes(id));
    const words = (ids: readonly string[]): string[] => ids.map(id => t(`name.${id}`));
    plate.write(words(men), words(fallen), g.gun.t - WRITE_FROM);
  }
  return {
    draw(ctx, dt) {
      const { g } = ctx;
      // at the very end it stands the shield up, for the names of everyone who came along
      const home = g.march?.id === 'capital' && g.phase === 'won' ? smooth(7.6, 9.4, g.gun.t) : 0;
      if (home) writeNames(g);
      else plate.write([], [], -1);
      const up = Math.max(home, smooth(0, 1, g.mech.guard));
      const critical = ctx.g.mech.press >= 100;
      ctx.feel.block = damp(ctx.feel.block, 0, 9, dt);
      drawBody(ctx, up, dt);
      drawShield(ctx, up, critical);
      drawLight(ctx, up, critical);
    },
  };
}
