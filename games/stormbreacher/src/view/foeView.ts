// The enemies, drawn part by part as instances, their shots, and what is left of the big ones.
import * as THREE from 'three';
import { BRIDGE } from '../data/routes.ts';
import { RETURN, SNIPER } from '../data/tune.ts';
import { clamp, damp } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import type { Enemy } from '../logic/types.ts';
import { type Ctx, laser } from './ctx.ts';
import { parts, pillbox } from './foeModels.ts';
import { barge } from './march/boats.ts';
import { sniper } from './march/sniper.ts';

type PartGeometry = ReturnType<typeof parts.gruntBody>;
export interface Wreck {
  x: number;
  y: number;
  z: number;
  t: number;
}
export interface FoeView {
  draw: (c: Ctx, dt: number) => void;
  wrecks: Wreck[];
  // the nests in use, so the camera can take away one that stands in its way
  nests: { model: THREE.Object3D; enemy: number }[];
}
const TANK_LOCK = 1.25; // s, the length of the aiming line (logic/foes.ts)
const FEW = { grunts: 36, hounds: 20, tanks: 3, rams: 4, nests: 4, targets: 3, snipers: 4, barges: 4 }; // as many as can be drawn at once

// one part of a kind of enemy: call `add` for each one alive, then `end`
function instanced(scene: THREE.Scene, geo: PartGeometry, max: number, solid: THREE.Material, glow: THREE.Material) {
  const meshes: THREE.InstancedMesh[] = [];
  const tint = new THREE.BufferAttribute(new Float32Array(max * 3).fill(1), 3);
  const make = (g: THREE.BufferGeometry | null, mat: THREE.Material, shadow: boolean): void => {
    if (!g) return;
    const mesh = new THREE.InstancedMesh(g, mat, max);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    // (the whole length at once: three r128 sizes it by the first count otherwise, see STYLE.md 3)
    if (shadow) mesh.instanceColor = tint;
    scene.add(mesh);
    meshes.push(mesh);
  };
  make(geo.solid, solid, true);
  make(geo.glow, glow, false);
  let n = 0;
  return {
    add(matrix: THREE.Matrix4, flash: number): void {
      if (n >= max) return;
      for (const mesh of meshes) mesh.setMatrixAt(n, matrix);
      tint.setXYZ(n, 1 + flash * 7, 1 + flash * 5, 1 + flash * 4);
      n++;
    },
    end(): void {
      for (const mesh of meshes) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
      tint.needsUpdate = true;
      n = 0;
    },
  };
}

export function createFoeView(c: Ctx): FoeView {
  const { scene } = c.stage;
  const part = (geo: PartGeometry, max: number) => instanced(scene, geo, max, c.mats.foe, c.mats.glow);
  const pieces = {
    gruntBody: part(parts.gruntBody(), FEW.grunts),
    gruntLeg: part(parts.gruntLeg(), FEW.grunts * 2),
    houndBody: part(parts.houndBody(), FEW.hounds),
    houndLeg: part(parts.houndLeg(), FEW.hounds * 4),
    tankHull: part(parts.tankHull(), FEW.tanks),
    tankTurret: part(parts.tankTurret(), FEW.tanks),
    ram: part(parts.ramBody(), FEW.rams),
    target: part(parts.target(), FEW.targets),
    sniper: part(sniper(), FEW.snipers),
    barge: part(barge(), FEW.barges),
  };
  const nests = Array.from({ length: FEW.nests }, () => {
    const model = pillbox(c.mats.concrete, c.mats.glow);
    model.visible = false;
    scene.add(model);
    return { model, enemy: 0 };
  });
  const wrecks: Wreck[] = [];
  const gait = new Map<number, number>(); // by enemy id: how far through its stride

  const body = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const turn = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const place = (x: number, y: number, z: number, yaw: number, pitch = 0): THREE.Matrix4 =>
    body.compose(at.set(x, y, z), turn.setFromEuler(angles.set(pitch, yaw, 0, 'YXZ')), one);
  const joint = (swing: number, x: number, y: number, z: number): THREE.Matrix4 =>
    limb.makeRotationX(swing).setPosition(x, y, z).premultiply(body);
  function stride(e: Enemy, by: number): number {
    const phase = (gait.get(e.id) ?? 0) + by;
    gait.set(e.id, phase);
    return phase;
  }

  function drawGrunt(e: Enemy, dt: number): void {
    const speed = Math.hypot(e.vx, e.vz);
    const walk = Math.min(1, speed / 3);
    const phase = stride(e, speed * dt * 1.7);
    const y = e.y + e.lift + Math.abs(Math.sin(phase)) * 0.09 * walk;
    pieces.gruntBody.add(place(e.x, y, e.z, e.yaw, speed * 0.02 + (e.drop ? -0.25 : 0)), e.flash);
    for (const s of [-1, 1]) {
      const swing = e.drop ? s * 0.6 : Math.sin(phase + (s > 0 ? Math.PI : 0)) * 0.62 * walk;
      pieces.gruntLeg.add(joint(swing, s * 0.34, 1.22, 0.04), e.flash);
    }
  }
  function drawHound(ctx: Ctx, e: Enemy, dt: number): void {
    const phase = stride(e, dt * 17);
    // it blinks faster the nearer it is to its victim
    const blink = Math.sin(e.t * (e.near < 12 ? 40 : 14)) > 0.4 ? 0.35 : 0;
    const y = e.y + Math.abs(Math.sin(phase)) * 0.22;
    pieces.houndBody.add(place(e.x, y, e.z, e.yaw, Math.sin(phase) * 0.13), e.flash + blink);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const swing = Math.sin(phase + (sz > 0 ? 1.9 : 0) + sx * 0.3) * 0.95;
        pieces.houndLeg.add(joint(swing, sx * 0.42, 0.82, sz * 0.52), e.flash);
      }
    if (lookRoll() < 0.2) ctx.fx.dust(e.x, e.z, 0.5);
  }
  function drawRam(ctx: Ctx, e: Enemy): void {
    const jolt = Math.sin(e.t * 6);
    pieces.ram.add(place(e.x, e.y + Math.abs(jolt) * 0.05, e.z, e.yaw, jolt * 0.012), e.flash);
    if (lookRoll() < 0.25) ctx.fx.dust(e.x, e.z, 0.6);
  }
  function drawTank(ctx: Ctx, e: Enemy): void {
    const m = ctx.g.mech;
    pieces.tankHull.add(place(e.x, e.y, e.z, e.yaw, Math.sin(ctx.t * 9) * 0.004 * (1 + e.vz)), e.flash);
    pieces.tankTurret.add(place(e.x, e.y + 1.85, e.z, e.turret), e.flash);
    if (lookRoll() < 0.3) ctx.fx.smoke(e.x, e.y + 1.6, e.z - 2.8, 0.5, { a: 0.3, l: 1 });
    if (e.lock <= 0) return;
    const near = 1 - e.lock / TANK_LOCK;
    a.set(e.x - Math.sin(e.turret) * 5, e.y + 2.35, e.z - Math.cos(e.turret) * 5);
    laser(ctx, a, b.set(m.x, m.y + 2.2, m.z), 0.05 + near * 0.16, 0.6 + near * 2);
  }
  function drawSniper(ctx: Ctx, e: Enemy): void {
    pieces.sniper.add(place(e.x, e.y + e.lift, e.z, e.yaw), e.flash);
    if (e.lock <= 0 || !e.target) return;
    const near = 1 - e.lock / SNIPER.aimSec;
    a.set(e.x, e.y + e.lift + 1.4, e.z);
    laser(ctx, a, b.set(e.target.x, e.target.y + 1.2, e.target.z), 0.03 + near * 0.07, 0.8 + near * 2.4);
  }
  function drawBarge(ctx: Ctx, e: Enemy): void {
    const y = BRIDGE.waterY + Math.sin(ctx.t * 1.3 + e.id) * 0.12;
    pieces.barge.add(place(e.x, y, e.z, e.yaw), e.flash);
    const glow = { l: 0.05, sp: 0, vy: 0, c: [5, 0.7, 0.2] as [number, number, number], a: e.warm * 0.6 };
    if (e.warm > 0) ctx.fx.fire(e.x, e.y + e.lift + 2.4, e.z, 0.5 + e.warm, glow);
  }
  function drawNest(ctx: Ctx, e: Enemy, dt: number): void {
    const taken = (id: number): boolean => ctx.g.enemies.some(o => o.id === id && o.hp > 0);
    const nest = nests.find(n => n.enemy === e.id) ?? nests.find(n => !taken(n.enemy));
    if (!nest) return;
    nest.enemy = e.id;
    nest.model.visible = true;
    nest.model.position.set(e.x, e.y - 0.3, e.z);
    const gun: THREE.Object3D = nest.model.userData.gun;
    if (e.target) {
      const want = clamp(Math.atan2(e.target.x - e.x, e.target.z - e.z - 3), -1.1, 1.1);
      gun.rotation.y = damp(gun.rotation.y, want, 7, dt);
    }
    if (e.warm > 0)
      ctx.fx.fire(e.x, e.y + 3.4, e.z + 4, 0.5 + e.warm, { l: 0.05, sp: 0, vy: 0, c: [5, 0.7, 0.2], a: e.warm * 0.6 });
  }
  function drawWrecks(ctx: Ctx, dt: number): void {
    for (const w of wrecks) {
      w.t += dt;
      if (w.t >= 60 || Math.abs(w.z - ctx.g.mech.z) >= 70 || lookRoll() >= 0.3) continue;
      const smoke = { l: 3, a: 0.5, vy: 3 };
      ctx.fx.smoke(w.x + lookBetween(-1, 1), w.y + 1.4, w.z + lookBetween(-1, 1), 1.3, smoke);
      if (lookRoll() < 0.5)
        ctx.fx.fire(w.x + lookBetween(-1.2, 1.2), w.y + 0.9, w.z + lookBetween(-1.2, 1.2), 0.9, { l: 0.5 });
    }
  }
  function drawShots(ctx: Ctx): void {
    const { g, fx } = ctx;
    for (const s of g.bullets) {
      const long = s.ours ? 0.045 : s.shell ? 0.075 : 0.05;
      const thrown = s.ours && s.damage >= RETURN.damage;
      const wide = thrown ? 0.3 : s.ours ? 0.12 : s.shell ? 0.75 : 0.27;
      const colour: [number, number, number] = thrown ? [8, 5, 1.6] : s.ours ? [1.6, 6, 3.6] : [7, 2.1, 0.5];
      fx.tracer(s.x, s.y, s.z, s.vx * long, s.vy * long, s.vz * long, wide, colour);
    }
    // the mortar shells are seen only as they come down
    for (const z of g.zones) {
      const left = (z.sec - z.t) / 0.4;
      if (left < 1) fx.tracer(z.x, groundY(z.x, z.z) + left * 34, z.z, 0.5, -5, 0.4, 0.4, [5, 3, 1.5]);
    }
  }
  return {
    wrecks,
    nests,
    draw(ctx, dt) {
      for (const n of nests) n.model.visible = false;
      for (const e of ctx.g.enemies) {
        if (e.hp <= 0) continue;
        if (e.kind === 'grunt') drawGrunt(e, dt);
        else if (e.kind === 'hound') drawHound(ctx, e, dt);
        else if (e.kind === 'ram') drawRam(ctx, e);
        else if (e.kind === 'target') pieces.target.add(place(e.x, e.y, e.z, 0), e.flash);
        else if (e.kind === 'tank') drawTank(ctx, e);
        else if (e.kind === 'sniper') drawSniper(ctx, e);
        else if (e.kind === 'barge') drawBarge(ctx, e);
        else drawNest(ctx, e, dt);
      }
      for (const p of Object.values(pieces)) p.end();
      drawWrecks(ctx, dt);
      drawShots(ctx);
    },
  };
}
