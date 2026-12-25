// Light, smoke, sparks, debris and rain. Effects are visual only and never change the rules of the fight.
import * as THREE from 'three';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import { createDebrisSystem, spawnDebris, updateDebris } from './fx/debris.ts';
import type { DebrisSystem } from './fx/debris.ts';
import {
  createQuadSystem,
  createStreakSystem,
  flowParticles,
  puffTexture,
  pushParticle,
  put3,
  put4,
  upload,
} from './fx/quads.ts';
import type { Puff, QuadSystem, Rgb, StreakSystem } from './fx/quads.ts';
import { createRain } from './fx/rain.ts';
import type { RainSystem } from './fx/rain.ts';

export interface FireOptions {
  sp?: number;
  vy?: number;
  l?: number;
  c?: Rgb;
  a?: number;
}

export interface SmokeOptions {
  sp?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  g?: number;
  l?: number;
  c?: Rgb;
  a?: number;
}

export interface SparkOptions {
  l?: number;
  w?: number;
  c?: Rgb;
  g?: number;
}

export interface BoomOptions {
  dim?: number;
  dust?: boolean;
  chunks?: number;
  metal?: boolean;
  air?: boolean;
  shake?: number;
}

export interface Fx {
  shake: number;
  kick: number;
  wind: number;
  fog: THREE.Color;
  rain: { value: number };
  rush: { value: number }; // 0..1, how far a charge blurs the picture
  fire(x: number, y: number, z: number, s: number, options?: FireOptions): void;
  smoke(x: number, y: number, z: number, s: number, options?: SmokeOptions): void;
  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, options?: SparkOptions): void;
  light(
    x: number,
    y: number,
    z: number,
    intensity: number,
    duration?: number,
    color?: THREE.Color | string | number,
  ): void;
  chunk(x: number, y: number, z: number, s: number, vx: number, vy: number, vz: number, c?: number): void;
  scorch(x: number, z: number, s: number): void;
  boom(x: number, y: number, z: number, s: number, options?: BoomOptions): void;
  dust(x: number, z: number, s: number, options?: SmokeOptions): void;
  ring(x: number, z: number, s: number, c?: Rgb): void;
  tracer(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number, c: Rgb): void;
  update(dt: number, t: number, cam: THREE.Camera): void;
  flush(): void;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  l: number;
  w: number;
  c: Rgb;
  g: number;
}

interface LightSlot {
  light: THREE.PointLight;
  time: number;
  duration: number;
  intensity: number;
}

interface Scorch {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  count: number;
  matrix: THREE.Matrix4;
  quaternion: THREE.Quaternion;
  euler: THREE.Euler;
  position: THREE.Vector3;
  scale: THREE.Vector3;
}

interface FxState {
  add: QuadSystem;
  smo: QuadSystem;
  str: StreakSystem;
  sparks: Spark[];
  debris: DebrisSystem;
  lights: LightSlot[];
  scorch: Scorch;
  rain: RainSystem;
}

function createFireParticle(x: number, y: number, z: number, s: number, options: FireOptions): Puff {
  const spread = options.sp ?? 1;
  const vx = lookBetween(-1, 1) * s * spread;
  const vy = (options.vy ?? 1.6) * lookBetween(0.4, 1.2) * s;
  const vz = lookBetween(-1, 1) * s * spread;
  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    s0: s * 0.7,
    s1: s * 1.9,
    r: lookRoll() * 6,
    vr: lookBetween(-1, 1),
    t: 0,
    l: options.l ?? lookBetween(0.28, 0.6),
    c: options.c || [5, 2.1, 0.55],
    a: options.a ?? 0.8,
    drag: 2.5,
  };
}

function createSmokeParticle(x: number, y: number, z: number, s: number, options: SmokeOptions): Puff {
  const spread = options.sp ?? 1.4;
  const vx = lookBetween(-1, 1) * spread + (options.vx || 0);
  const vy = (options.vy ?? 1.8) * lookBetween(0.5, 1.2);
  const vz = lookBetween(-1, 1) * spread + (options.vz || 0);
  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    s0: s,
    s1: s * (options.g ?? 3),
    r: lookRoll() * 6,
    vr: lookBetween(-0.5, 0.5),
    t: 0,
    l: options.l ?? lookBetween(1.6, 3.4),
    c: options.c || [0.055, 0.056, 0.06],
    a: options.a ?? 0.6,
    drag: 1.1,
    wind: 1,
  };
}

function spawnSpark(
  sparks: Spark[],
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  options: SparkOptions,
): void {
  if (sparks.length > 520) sparks.shift();
  sparks.push({
    x,
    y,
    z,
    vx,
    vy,
    vz,
    t: 0,
    l: options.l ?? lookBetween(0.25, 0.7),
    w: options.w ?? 0.06,
    c: options.c || [6, 3, 0.9],
    g: options.g ?? 16,
  });
}

function createLights(scene: THREE.Scene): LightSlot[] {
  return Array.from({ length: 5 }, () => {
    const light = new THREE.PointLight(0xffa050, 0, 38, 2);
    scene.add(light);
    return { light, time: 0, duration: 1, intensity: 0 };
  });
}

function updateLight(
  lights: LightSlot[],
  x: number,
  y: number,
  z: number,
  intensity: number,
  duration: number,
  color: THREE.Color | string | number,
): void {
  let target = lights[0];
  for (let i = 1; i < lights.length; i++) {
    const candidate = lights[i];
    const targetScore = target.intensity * (1 - target.time / target.duration);
    const candidateScore = candidate.intensity * (1 - candidate.time / candidate.duration);
    if (targetScore < candidateScore) continue;
    target = candidate;
  }
  target.light.position.set(x, y, z);
  target.light.color.set(color);
  target.intensity = intensity;
  target.duration = duration;
  target.time = 0;
}

function updateLights(lights: LightSlot[], dt: number): void {
  for (const slot of lights) {
    slot.time += dt;
    slot.light.intensity = slot.time < slot.duration ? slot.intensity * (1 - slot.time / slot.duration) : 0;
  }
}

function createScorch(scene: THREE.Scene): Scorch {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: puffTexture,
    color: 0x050505,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, 70);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    count: 0,
    matrix: new THREE.Matrix4(),
    quaternion: new THREE.Quaternion(),
    euler: new THREE.Euler(),
    position: new THREE.Vector3(),
    scale: new THREE.Vector3(),
  };
}

function stampScorch(scorch: Scorch, x: number, z: number, s: number): void {
  const i = scorch.count++ % 70;
  scorch.matrix.compose(
    scorch.position.set(x, groundY(x, z) + 0.07, z),
    scorch.quaternion.setFromEuler(scorch.euler.set(0, lookRoll() * 6, 0)),
    scorch.scale.set(s, 1, s),
  );
  scorch.mesh.setMatrixAt(i, scorch.matrix);
  scorch.mesh.count = Math.min(70, scorch.count);
  scorch.mesh.instanceMatrix.needsUpdate = true;
}

function addTracer(
  str: StreakSystem,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  w: number,
  c: Rgb,
): void {
  if (str.n >= str.cap) return;
  const i = str.n;
  str.n++;
  put4(str.A, i, x, y, z, w);
  put3(str.B, i, dx, dy, dz);
  put3(str.C, i, c[0], c[1], c[2]);
}

function flushStreaks(str: StreakSystem): void {
  str.mesh.geometry.instanceCount = str.n;
  str.mesh.visible = str.n > 0;
  upload(str.n, str.a, str.b, str.c);
  str.n = 0;
}

function boomFx(
  F: Fx,
  state: FxState,
  x: number,
  y: number,
  z: number,
  s: number,
  options: BoomOptions,
  quality: number,
): void {
  const n = quality;
  F.light(x, y + 1.4 * s, z, 7 * s * (options.dim || 1), 0.32 + s * 0.1);
  pushParticle(state.add, {
    x,
    y: y + s * 0.5,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    s0: s * 3.4,
    s1: s * 5.4,
    r: lookRoll() * 6,
    vr: 0,
    t: 0,
    l: 0.11,
    c: [9, 6, 3],
    a: options.dim || 1,
    drag: 0,
  });
  for (let i = 0; i < 9 * n; i++) {
    const px = x + lookBetween(-0.5, 0.5) * s;
    const py = y + lookBetween(0, 0.8) * s;
    const pz = z + lookBetween(-0.5, 0.5) * s;
    const size = s * lookBetween(0.7, 1.3);
    F.fire(px, py, pz, size, { sp: 3, vy: 3.2 });
  }
  for (let i = 0; i < 9 * n; i++) {
    const px = x + lookBetween(-0.8, 0.8) * s;
    const py = y + lookBetween(0.2, 1.4) * s;
    const pz = z + lookBetween(-0.8, 0.8) * s;
    const size = s * lookBetween(0.9, 1.5);
    F.smoke(px, py, pz, size, {
      sp: 2.6 * s,
      vy: 3 * s,
      l: lookBetween(1.4, 3.2),
      c: options.dust ? [0.13, 0.115, 0.095] : [0.05, 0.05, 0.054],
    });
  }
  for (let i = 0; i < 22 * n; i++) {
    const angle = lookRoll() * 6.28;
    const speed = lookBetween(6, 22) * Math.sqrt(s);
    F.spark(x, y + 0.4, z, Math.cos(angle) * speed, lookBetween(3, 18) * Math.sqrt(s), Math.sin(angle) * speed, {
      w: 0.08,
    });
  }
  for (let i = 0; i < (options.chunks ?? 6) * n; i++) {
    const angle = lookRoll() * 6.28;
    const speed = lookBetween(3, 11) * Math.sqrt(s);
    const size = lookBetween(0.12, 0.42) * Math.sqrt(s);
    const lift = lookBetween(5, 13);
    F.chunk(x, y + 0.5, z, size, Math.cos(angle) * speed, lift, Math.sin(angle) * speed, options.metal ? 1 : 0);
  }
  if (!options.air) F.scorch(x, z, s * 4.2);
  F.shake = Math.max(F.shake, options.shake ?? 0);
}

function dustFx(F: Fx, x: number, z: number, s: number, options: SmokeOptions): void {
  F.smoke(x, groundY(x, z) + 0.3, z, s, {
    c: [0.12, 0.105, 0.085],
    a: 0.34,
    l: lookBetween(0.6, 1.3),
    vy: 0.8,
    g: 3.4,
    ...options,
  });
}

function ringFx(F: Fx, x: number, z: number, s: number, color: Rgb): void {
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * 6.283;
    const speed = s * lookBetween(5, 8);
    F.smoke(x + Math.cos(angle), groundY(x, z) + 0.4, z + Math.sin(angle), s * 0.9, {
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      sp: 0.4,
      vy: 0.6,
      l: lookBetween(0.6, 1.2),
      c: color,
      a: 0.42,
    });
  }
}

const sparkColour: Rgb = [0, 0, 0]; // (one for all of them: hundreds fly at a time)
function updateSparks(sparks: Spark[], tracer: Fx['tracer'], dt: number): void {
  let count = 0;
  for (const p of sparks) {
    p.t += dt;
    if (p.t > p.l) continue;
    p.vy -= p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const gy = groundY(p.x, p.z);
    if (p.y < gy) {
      p.y = gy;
      p.vy *= -0.35;
      p.vx *= 0.6;
      p.vz *= 0.6;
    }
    const k = 1 - p.t / p.l;
    for (let i = 0; i < 3; i++) sparkColour[i] = p.c[i] * k;
    tracer(p.x, p.y, p.z, p.vx * 0.035, p.vy * 0.035, p.vz * 0.035, p.w, sparkColour);
    sparks[count] = p;
    count++;
  }
  sparks.length = count;
}

function updateFx(F: Fx, state: FxState, dt: number, t: number, cam: THREE.Camera): void {
  state.smo.fog.copy(F.fog);
  flowParticles(state.add, dt, true, F.wind);
  flowParticles(state.smo, dt, false, F.wind);
  updateSparks(state.sparks, F.tracer, dt);
  updateDebris(state.debris, dt);
  updateLights(state.lights, dt);
  state.rain.time.value = t;
  state.rain.center.value.copy(cam.position);
  F.shake *= Math.exp(-5.5 * dt);
  F.kick *= Math.exp(-12 * dt);
}

export function makeFx(scene: THREE.Scene, chunkMaterial: THREE.Material, quality = 1): Fx {
  const add = createQuadSystem(700, true);
  const smo = createQuadSystem(900, false);
  const rush = { value: 0 };
  const str = createStreakSystem(1100, rush);
  scene.add(add.mesh, smo.mesh, str.mesh);
  const state: FxState = {
    add,
    smo,
    str,
    sparks: [],
    debris: createDebrisSystem(scene, chunkMaterial),
    lights: createLights(scene),
    scorch: createScorch(scene),
    rain: createRain(scene, quality),
  };
  const F: Fx = {
    shake: 0,
    kick: 0,
    wind: 2.2,
    fog: new THREE.Color(),
    rain: state.rain.strength,
    rush,
    fire: (x, y, z, s, options = {}) => {
      pushParticle(state.add, createFireParticle(x, y, z, s, options));
    },
    smoke: (x, y, z, s, options = {}) => {
      pushParticle(state.smo, createSmokeParticle(x, y, z, s, options));
    },
    spark: (x, y, z, vx, vy, vz, options = {}) => {
      spawnSpark(state.sparks, x, y, z, vx, vy, vz, options);
    },
    light: (x, y, z, intensity, duration = 0.25, color = 0xffa050) => {
      updateLight(state.lights, x, y, z, intensity, duration, color);
    },
    chunk: (x, y, z, s, vx, vy, vz, c = 0) => {
      spawnDebris(state.debris, x, y, z, s, vx, vy, vz, c);
    },
    scorch: (x, z, s) => {
      stampScorch(state.scorch, x, z, s);
    },
    boom: (x, y, z, s, options = {}) => {
      boomFx(F, state, x, y, z, s, options, quality);
    },
    dust: (x, z, s, options = {}) => {
      dustFx(F, x, z, s, options);
    },
    ring: (x, z, s, c = [0.14, 0.12, 0.1]) => {
      ringFx(F, x, z, s, c);
    },
    tracer: (x, y, z, dx, dy, dz, w, c) => {
      addTracer(state.str, x, y, z, dx, dy, dz, w, c);
    },
    update: (dt, t, cam) => {
      updateFx(F, state, dt, t, cam);
    },
    flush: () => {
      flushStreaks(state.str);
    },
  };
  return F;
}
