// The two great guns: the fortress gun over the gate, and the battery that walks to the church. Both charge up in a
// glow, draw their line on the ground, and send one heavy shell.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { DRILL, GATE_Z } from '../data/field.ts';
import { CANNON, DRILL_TUNE, GATE_GUN, SHELL, WALKER } from '../data/tune.ts';
import { angDiff, clamp, damp, lerp, smooth } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import type { Cannon, Walker } from '../logic/types.ts';
import { atLeast, type Ctx, laser, volumeAt } from './ctx.ts';
import { battery } from './foeModels.ts';
import { createMarchGuns } from './marchGuns.ts';
import { U } from './world.ts';

const SHELL_SEC = 0.09;
const TURRET_Y = 20.6;

export interface BigGuns {
  draw: (c: Ctx, dt: number) => void;
  // a shell from the muzzle to (x, z)
  shootGate: (c: Ctx, x: number, z: number) => void;
  shootWalker: (c: Ctx, x: number, z: number) => void;
  shootCannon: (c: Ctx, from: Cannon, x: number, z: number) => void;
  burstCannon: (c: Ctx, at: Cannon, n: number) => void;
  sendBack: (c: Ctx, d: { ok: boolean; fx: number; fz: number; d: number }) => void;
  burstWalker: (c: Ctx) => void;
  crackGate: (c: Ctx) => void; // the shell came back: the gate is cracked and the gun above it is hit
  openGate: (c: Ctx) => void;
  reset: (c: Ctx) => void;
}
interface Flight {
  t: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
}
interface WayBack {
  t: number;
  sec: number;
  hits: boolean;
  rise: number; // how much higher than the shield it strikes (m)
  x: number;
  z: number;
  fx: number;
  fz: number;
}
interface Falling {
  t: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}
type WalkerModel = ReturnType<typeof battery>;
interface Leg {
  part: WalkerModel['legs'][number];
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  t: number; // 0..1 of the step; 1: on the ground
}

const haloMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: { k: { value: 0 }, c: { value: new THREE.Color(1, 0.3, 0.1) } },
    vertexShader:
      'varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float k; uniform vec3 c; varying vec2 v;
void main(){
  float d=length(v)*2.;
  float a=pow(max(0.,1.-d),3.)*2.2+pow(max(0.,1.-abs(v.y)*26.),2.)*max(0.,1.-abs(v.x)*2.)*1.4;
  gl_FragColor=vec4(c*a*k,1.);
}`,
  });

export function createBigGuns(c: Ctx): BigGuns {
  const { scene, camera } = c.stage;
  const haloMat = haloMaterial();
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  halo.renderOrder = 9;
  // the caught shell, burning on the shield
  const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5, 2.4) });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), orbMat);
  orb.visible = false;
  const walker = battery(c.mats.foe, c.mats.glow);
  walker.root.visible = false;
  walker.root.rotation.y = Math.PI;
  const vents = walker.vents.map(v => {
    const heat = new THREE.MeshBasicMaterial({ color: COLOR.ventCold });
    v.core.material = heat;
    return { v, heat };
  });
  scene.add(halo, orb, walker.root);

  const marchGuns = createMarchGuns(c);

  let flight: Flight | null = null;
  let wayBack: WayBack | null = null;
  let turretFall = 0; // seconds since the gate went (0: it stands)
  let legs: Leg[] | null = null;
  const doors = new Map<object, Falling>();
  const muzzle = new THREE.Vector3();
  const p = new THREE.Vector3();

  function glowAt(where: THREE.Vector3, size: number, k: number): void {
    halo.position.copy(where);
    halo.quaternion.copy(camera.quaternion);
    halo.scale.setScalar(size);
    haloMat.uniforms.k.value = k;
  }
  const heatMuzzle = (mat: THREE.MeshBasicMaterial, k: number): void => {
    mat.color.setRGB(k * k * 12, k * k * 4, k * 2);
  };
  function shoot(ctx: Ctx, from: THREE.Vector3, to: THREE.Vector3, size: number): void {
    flight = { t: 0, from: from.clone(), to };
    ctx.fx.boom(from.x, from.y, from.z, size, { air: true, chunks: 0, shake: 0.5 });
  }
  function drawFlight(ctx: Ctx, dt: number): void {
    if (flight) {
      flight.t += dt / SHELL_SEC;
      const { from, to, t } = flight;
      if (t >= 1) flight = null;
      else {
        p.copy(from).lerp(to, t);
        const long = 0.25;
        const [dx, dy, dz] = [(to.x - from.x) * long, (to.y - from.y) * long, (to.z - from.z) * long];
        ctx.fx.tracer(p.x, p.y, p.z, dx, dy, dz, 2.6, [12, 6, 2]);
      }
    }
    if (!wayBack) return;
    const b = wayBack;
    b.t += dt;
    const u = b.t / b.sec;
    p.set(b.x + b.fx * SHELL.speed * b.t, 2.6 + (b.hits ? b.rise * u : 0), b.z + b.fz * SHELL.speed * b.t);
    ctx.fx.tracer(p.x, p.y, p.z, b.fx * 9, 0.4, b.fz * 9, 1.7, [12, 6, 2]);
    ctx.fx.fire(p.x, p.y, p.z, 1.6, { l: 0.25 });
    if (u >= 1) wayBack = null;
  }

  // the fortress gun turns to the mech, glows, and its line grows thick
  function drawGateGun(ctx: Ctx, dt: number): void {
    const { g, world, fx } = ctx;
    const { gun, mech: m } = g;
    if (g.zone === 3 && g.phase === 'play' && gun.st !== 'idle' && gun.st !== 'cracked') {
      const yaw = Math.atan2(gun.x, gun.z - GATE_Z) + Math.PI;
      world.gun.turret.rotation.y = damp(world.gun.turret.rotation.y, yaw, 4, dt);
      world.gun.barrel.rotation.x = damp(world.gun.barrel.rotation.x, -0.42, 3, dt);
    }
    const door = g.walls[3].parts[0];
    world.gateCrack.visible = door.fuse >= 1 && door.alive;
    // the gun hangs down, burning, once its own shell came back
    if (gun.st === 'cracked') {
      world.gun.barrel.rotation.x = damp(world.gun.barrel.rotation.x, 0.35, 2, dt);
      if (lookRoll() < 0.25) {
        world.gun.maw.getWorldPosition(p);
        fx.smoke(p.x, p.y, p.z, 2, { l: 3, a: 0.5, vy: 4 });
      }
    }
    world.gun.maw.getWorldPosition(muzzle);
    const k = gun.st === 'aim' ? gun.t / GATE_GUN.aimSec : 0;
    heatMuzzle(world.gun.maw.material, k);
    glowAt(muzzle, 10 + k * 34, k * k * 1.5);
    U.beamP.value.x = 0;
    if (k <= 0) return;
    laser(ctx, muzzle, p.set(m.x, 2.6, m.z - 2.5), 0.04 + k * k * 0.32, 0.5 + k * 2.4);
    const l = Math.hypot(m.x, m.z - GATE_Z);
    U.beam.value.set(0, GATE_Z, m.x / l, (m.z - GATE_Z) / l);
    U.beamP.value.set(1, 3.4, k, 0);
    atLeast(ctx, k * k * 0.16);
    if (lookRoll() >= k) return;
    const near = (): number => lookBetween(-5, 5);
    const drift = { g: 0, w: 0.09, l: 0.4 };
    fx.spark(
      muzzle.x + near(),
      muzzle.y + near(),
      muzzle.z + lookBetween(0, 5),
      lookBetween(-2, 2),
      lookBetween(-2, 2),
      lookBetween(-1, 3),
      drift,
    );
  }
  // the old gun of the drill: the same glow and the same line on the ground
  function drawDrillGun(ctx: Ctx, dt: number): void {
    const { g, world } = ctx;
    const { barrel, maw } = world.drill;
    const { x, z } = g.mech;
    const broken = g.lesson.n > 4;
    const k = g.gun.st === 'aim' ? clamp(g.gun.t / DRILL_TUNE.aim, 0, 1) : 0;
    barrel.rotation.y = damp(barrel.rotation.y, Math.atan2(x, z - DRILL.cannonZ), 4, dt);
    barrel.rotation.x = damp(barrel.rotation.x, broken ? 0.3 : -0.06, 4, dt);
    maw.getWorldPosition(muzzle);
    heatMuzzle(maw.material, k);
    glowAt(muzzle, 5 + k * 16, k * k * 1.3);
    U.beamP.value.x = 0;
    if (broken && lookRoll() < 0.25) ctx.fx.smoke(muzzle.x, muzzle.y, muzzle.z - 3, 1.4, { l: 3, a: 0.5, vy: 3 });
    if (k <= 0) return;
    const l = Math.hypot(x, z - DRILL.cannonZ);
    laser(ctx, muzzle, p.set(x, 2.4, z - 2.5), 0.04 + k * k * 0.25, 0.5 + k * 2);
    U.beam.value.set(0, DRILL.cannonZ, x / l, (z - DRILL.cannonZ) / l);
    U.beamP.value.set(1, 2.9, k, 0);
  }
  // the guns of the marches: the one that aims glows and draws its line
  function drawCannons(ctx: Ctx, _dt: number): void {
    const { g } = ctx;
    const c = g.march?.cannons.find(o => o.st === 'aim');
    U.beamP.value.x = 0;
    haloMat.uniforms.k.value = 0;
    if (!c) return;
    const k = clamp(c.t / CANNON.aimSec, 0, 1);
    marchGuns.muzzleOf(c, muzzle);
    glowAt(muzzle, 5 + k * 22, k * k * 1.3);
    const [dx, dz] = [c.tx - c.x, c.tz - c.z];
    const l = Math.hypot(dx, dz) || 1;
    laser(ctx, muzzle, p.set(c.tx, 1.2, c.tz), 0.04 + k * k * 0.25, 0.5 + k * 2);
    U.beam.value.set(c.x, c.z, dx / l, dz / l);
    U.beamP.value.set(1, CANNON.line, k, 0);
    atLeast(ctx, k * k * 0.1);
  }
  // the shell stopped on the shield, before it is let go
  function drawCaught(ctx: Ctx): void {
    const { gun, mech: m } = ctx.g;
    orb.visible = m.shell;
    if (!orb.visible) return;
    const size = gun.st === 'catch' ? 1.9 - gun.t * 0.32 : 1.15;
    orb.position.set(m.x - Math.sin(m.yaw) * 3.4, 2.9, m.z - Math.cos(m.yaw) * 3.4);
    orb.scale.setScalar(size * (1 + Math.sin(ctx.t * 50) * 0.07));
    glowAt(orb.position, 26, 0.8);
    for (let i = 0; i < 4; i++) {
      const [vx, vy, vz] = [lookBetween(-20, 20), lookBetween(-2, 18), lookBetween(-4, 20)];
      ctx.fx.spark(orb.position.x, 2.9, orb.position.z, vx, vy, vz, { w: 0.09 });
    }
    ctx.fx.dust(m.x + lookBetween(-2, 2), m.z + 1, 1.3);
    atLeast(ctx, 0.32);
    ctx.feel.crit = 0.8;
  }
  function drawGateFall(ctx: Ctx, dt: number): void {
    for (const d of ctx.world.doors) {
      const f = doors.get(d);
      if (!f) continue;
      f.t += dt;
      f.vy -= 14 * dt;
      d.m.position.set(
        d.m.position.x + f.vx * dt,
        Math.max(-6, d.m.position.y + f.vy * dt),
        d.m.position.z + f.vz * dt,
      );
      d.m.rotation.x -= f.spin * dt;
      d.m.rotation.y += d.s * f.spin * 0.5 * dt;
      if (f.t > 3) d.m.visible = false;
    }
    if (!turretFall) return;
    turretFall += dt;
    const { turret } = ctx.world.gun;
    turret.rotation.z = Math.min(0.5, turretFall * 0.24);
    turret.position.y = TURRET_Y - Math.min(5, turretFall * turretFall * 0.8);
    if (turretFall >= 6 || lookRoll() >= 0.12) return;
    const [x, y, z] = [lookBetween(-22, 22), lookBetween(8, 25), GATE_Z + lookBetween(-6, 2)];
    ctx.fx.boom(x, y, z, lookBetween(1.4, 3), { shake: 0.35, air: true, chunks: 10 });
    ctx.sound.boom(1.6, 0.7);
  }

  // Each foot stays where it stands until the body has left it behind; then it steps, one at a time.
  function stepLegs(ctx: Ctx, w: Walker, dt: number): Leg[] {
    const home = (l: { sx: number; sz: number }): [number, number] => [w.x - l.sx * 6.6, w.z - l.sz * 6.4];
    legs ??= walker.legs.map(part => {
      const [x, z] = home(part);
      return { part, x, z, fromX: x, fromZ: z, toX: x, toZ: z, t: 1 };
    });
    const all = legs;
    for (const l of all) {
      const [x, z] = home(l.part);
      if (l.t >= 1 && Math.hypot(x - l.x, z - l.z) > 2.6 && all.every(o => o === l || o.t >= 1))
        Object.assign(l, { fromX: l.x, fromZ: l.z, toX: x, toZ: z + (w.st === 'walk' ? 1.6 : 0), t: 0 });
      if (l.t >= 1) continue;
      l.t = Math.min(1, l.t + dt * 1.7);
      const u = smooth(0, 1, l.t);
      l.x = lerp(l.fromX, l.toX, u);
      l.z = lerp(l.fromZ, l.toZ, u);
      if (l.t < 1) continue;
      const m = ctx.g.mech;
      ctx.fx.dust(l.x, l.z, 2.4);
      atLeast(ctx, 0.3 * clamp(1.4 - Math.hypot(l.x - m.x, l.z - m.z) / 60, 0.2, 1));
      ctx.sound.boom(0.9, 0.5 * volumeAt(ctx, l.x, l.z));
    }
    return all;
  }
  // bends the hip and the knee so the foot is where it stands (the model faces the other way, so x and z flip)
  function poseLeg(l: Leg, w: Walker): void {
    const { part } = l;
    const lift = l.t < 1 ? Math.sin(l.t * Math.PI) * 2.6 : 0;
    const y = groundY(l.x, l.z) + lift;
    part.foot.position.set(-(l.x - w.x), y, -(l.z - w.z));
    const dx = part.foot.position.x - part.sx * 3.9;
    const dz = part.foot.position.z - part.sz * 3.2;
    const dy = y + 1.2 - (walker.body.position.y - 0.4);
    const flat = Math.hypot(dx, dz);
    const { L1, L2 } = part;
    const reach = clamp(Math.hypot(flat, dy), 3, L1 + L2 - 0.1);
    const hip = Math.acos(clamp((L1 ** 2 + reach * reach - L2 ** 2) / (2 * L1 * reach), -1, 1));
    const knee = Math.acos(clamp((L1 ** 2 + L2 ** 2 - reach * reach) / (2 * L1 * L2), -1, 1));
    part.hip.rotation.y = Math.atan2(-dz, dx);
    part.hip.rotation.z = Math.atan2(dy, flat) + hip;
    part.knee.rotation.z = -(Math.PI - knee);
  }
  function drawVents(ctx: Ctx, w: Walker, dt: number): void {
    vents.forEach(({ v, heat }, i) => {
      const open = w.hits > i ? 1 : 0;
      heat.color.setRGB(0.06 + open * (4 + Math.sin(ctx.t * 20)), 0.03 + open * 1.2, 0.02 + open * 0.3);
      v.flap.rotation.z = damp(v.flap.rotation.z, open * v.s * 1.6, 4, dt);
      if (!open || lookRoll() >= 0.4) return;
      v.core.getWorldPosition(p);
      ctx.fx.smoke(p.x, p.y, p.z, 1.2, { a: 0.5, vy: 3 });
      if (lookRoll() < 0.4) ctx.fx.fire(p.x, p.y, p.z, 1, { l: 0.4 });
    });
  }
  function drawWalker(ctx: Ctx, dt: number): void {
    const w = ctx.g.night.walker;
    walker.root.visible = !!w;
    U.beamP.value.x = 0;
    haloMat.uniforms.k.value = 0;
    if (!w) return;
    const fall = smooth(0, 2.4, w.fall);
    walker.root.position.set(w.x, 0, w.z);
    walker.body.position.y = 7.2 + groundY(w.x, w.z) + Math.sin(ctx.t * 1.1) * 0.12 - fall * 4.6;
    walker.body.rotation.set(fall * 0.25, 0, fall * 0.35);
    for (const l of stepLegs(ctx, w, dt)) poseLeg(l, w);
    const aiming = w.st === 'aim';
    const k = aiming ? clamp(w.t / WALKER.aimSec, 0, 1) : 0;
    const yaw = aiming ? Math.atan2(-(w.tx - w.x), -(w.tz - w.z)) - Math.PI : 0;
    walker.turret.rotation.y = damp(walker.turret.rotation.y, angDiff(0, yaw), 4, dt);
    walker.gun.rotation.x = damp(walker.gun.rotation.x, aiming ? -0.2 : 0.05, 3, dt);
    walker.maw.getWorldPosition(muzzle);
    heatMuzzle(walker.maw.material, k);
    glowAt(muzzle, 6 + k * 24, k * k * 1.3);
    drawVents(ctx, w, dt);
    if (k > 0) {
      const dx = w.tx - w.x;
      const dz = w.tz - w.z;
      const l = Math.hypot(dx, dz);
      laser(ctx, muzzle, p.set(w.tx, 1.2, w.tz), 0.04 + k * k * 0.25, 0.5 + k * 2);
      U.beam.value.set(w.x, w.z, dx / l, dz / l);
      U.beamP.value.set(1, WALKER.line, k, 0);
      atLeast(ctx, k * k * 0.12);
    }
    if (fall <= 0 || lookRoll() >= 0.2) return;
    const [x, y, z] = [w.x + lookBetween(-5, 5), lookBetween(1, 8), w.z + lookBetween(-5, 5)];
    ctx.fx.boom(x, y, z, lookBetween(1.2, 2.6), { air: true, metal: true, shake: 0.3 });
  }

  return {
    draw(ctx, dt) {
      drawFlight(ctx, dt);
      marchGuns.draw(ctx, dt);
      if (ctx.g.mission !== 'church') walker.root.visible = false;
      if (ctx.g.mission === 'church') drawWalker(ctx, dt);
      else if (ctx.g.mission === 'drill') drawDrillGun(ctx, dt);
      else if (ctx.g.march) drawCannons(ctx, dt);
      else {
        drawGateGun(ctx, dt);
        drawGateFall(ctx, dt);
      }
      drawCaught(ctx);
    },
    shootGate(ctx, x, z) {
      const { maw } = ctx.g.mission === 'drill' ? ctx.world.drill : ctx.world.gun;
      maw.getWorldPosition(muzzle);
      shoot(ctx, muzzle, new THREE.Vector3(x, 2.8, z - 2.6), 4);
    },
    shootWalker(ctx, x, z) {
      walker.maw.getWorldPosition(muzzle);
      shoot(ctx, muzzle, new THREE.Vector3(x, 2.4, z), 3);
    },
    sendBack(ctx, d) {
      const m = ctx.g.mech;
      const sec = Math.max(0.2, d.d / SHELL.speed);
      const rise = ctx.g.march ? 3.5 : { church: 5.5, beach: 3.5, drill: 0 }[ctx.g.mission as 'church'];
      wayBack = { t: 0, sec, hits: d.ok, rise, x: m.x + d.fx * 3, z: m.z + d.fz * 3, fx: d.fx, fz: d.fz };
    },
    shootCannon(ctx, from, x, z) {
      marchGuns.muzzleOf(from, muzzle);
      shoot(ctx, muzzle, new THREE.Vector3(x, 2.4, z), 2.6);
    },
    burstCannon(ctx, at, n) {
      for (let i = 0; i < n; i++) {
        const [x, y, z] = [at.x + lookBetween(-3, 3), at.y + lookBetween(-3, 1.5), at.z + lookBetween(-3, 3)];
        ctx.fx.boom(x, y, z, lookBetween(1.6, 3), { air: true, metal: true, chunks: 14, shake: 0.9 });
      }
    },
    burstWalker(ctx) {
      walker.body.getWorldPosition(p);
      for (let i = 0; i < 6; i++) {
        const [x, y, z] = [p.x + lookBetween(-4, 4), p.y + lookBetween(-1, 4), p.z + lookBetween(-3, 3)];
        ctx.fx.boom(x, y, z, lookBetween(1.6, 3), { air: true, metal: true, chunks: 16, shake: 1 });
      }
    },
    crackGate(ctx) {
      for (let i = 0; i < 6; i++) {
        const [x, y] = [lookBetween(-5, 5), lookBetween(2, 11)];
        ctx.fx.boom(x, y, GATE_Z + 2, lookBetween(1.6, 3), { metal: true, chunks: 14, shake: 1 });
      }
      ctx.world.gun.maw.getWorldPosition(p);
      ctx.fx.boom(p.x, p.y, p.z, 3, { air: true, metal: true, chunks: 12, shake: 0.6 });
    },
    openGate(ctx) {
      turretFall = 0.01;
      for (const d of ctx.world.doors) {
        const spin = lookBetween(1.5, 3);
        doors.set(d, { t: 0, vx: d.s * lookBetween(5, 9), vy: lookBetween(5, 8), vz: -lookBetween(24, 32), spin });
      }
    },
    reset(ctx) {
      flight = null;
      wayBack = null;
      turretFall = 0;
      legs = null;
      doors.clear();
      orb.visible = false;
      for (const d of ctx.world.doors) {
        d.m.position.set(d.s * 4.45, -0.4, 0);
        d.m.rotation.set(0, 0, 0);
        d.m.visible = true;
      }
      ctx.world.gun.turret.position.y = TURRET_Y;
      ctx.world.gun.turret.rotation.set(0, Math.PI, 0);
      ctx.world.gun.barrel.rotation.x = 0;
    },
  };
}
