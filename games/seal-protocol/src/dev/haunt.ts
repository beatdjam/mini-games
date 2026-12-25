// Plays scripted moments of the haunts and the effects in a dark corridor: /games/seal-protocol/src/dev/haunt.html
// Buttons pick a moment; `dev.shoot(name, t, view)` runs one to a time and returns the picture, for the screenshots.
import { createRng } from '@engine/core/index.ts';
import type { Anomaly, Foe, FoeState, Game, GameEvent, Player, Vec } from '../logic/types.ts';
import type { AmmoId, FoeKind, KindId } from '../data/ids.ts';
import type { Part } from '../view/contract.ts';
import { createFx } from '../view/fx.ts';
import { createHaunt } from '../view/haunt/haunt.ts';
import { createRoom } from './hauntRoom.ts';
import { MOMENTS, type Moment } from './hauntMoments.ts';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const room = createRoom(canvas);
const { stage } = room;

export interface World {
  g: Game;
  say: (e: GameEvent) => void;
  shoot: (ammo: AmmoId, to: Vec, hit: Extract<GameEvent, { type: 'shot' }>['hit']) => void;
  foe: (kind: FoeKind, x: number, z: number, state?: FoeState) => Foe;
  turn: (foe: Foe, state: FoeState) => void;
}
const player = (): Player => ({
  x: 0, y: 0, z: 0, yaw: 0, pitch: -0.05, vx: 0, vz: 0, hp: 100, crouch: 0, aim: 0, sprinting: false, torch: true,
  doing: 'none', doT: 0, doFor: 0, ammo: 'ball', mag: 30, reserve: { ball: 90, salt: 60, iron: 60, paper: 60 },
  nextAmmo: 'ball', spread: 0, bandages: 2, bellT: 99, hurtT: 99,
}); // prettier-ignore

const before = new Set(stage.scene.children);
const born = performance.now();
const parts: Part[] = [createHaunt(stage.scene), createFx(stage)];
const made = performance.now() - born; // ms to build what does not depend on the anomaly
let world: World;
let moment: Moment = MOMENTS[0];
let t = 0;

function newWorld(kind: KindId): World {
  const anomaly: Anomaly = {
    kind, x: 0, y: 0, z: -8, yaw: Math.PI, state: 'hidden', stateT: 0, bind: 0, wrath: 0, charge: 0, open: 0, goal: null,
  }; // prettier-ignore
  const g: Game = {
    seed: 1, rng: createRng(1), t: 0, stage: 'search', school: room.school, p: player(), foes: [], anomaly, taint: 0,
    truth: { kind, bind: 'salt', calm: 'comb', place: 'music' },
    left: { kind: [], bind: [], calm: [], place: [] },
    chosen: { kind: null, bind: null, calm: null, place: null },
    clues: [], props: [], lit: {}, relics: [], loot: [], altar: null, near: null, kills: 0, emit: () => {},
  }; // prettier-ignore
  const say = (e: GameEvent): void => parts.forEach(p => p.on(e, g));
  g.emit = say;
  let ids = 1;
  return {
    g,
    say,
    shoot(ammo, to, hit) {
      const { p } = g;
      const from = { x: p.x + Math.cos(p.yaw) * 0.2 - Math.sin(p.yaw) * 0.7, y: 1.42, z: p.z - Math.cos(p.yaw) * 0.7 };
      say({ type: 'shot', ammo, from, to, hit });
    },
    foe(kind, x, z, state = 'walk') {
      const f: Foe = { id: ids++, kind, x, y: 0, z, yaw: Math.PI, hp: 60, maxHp: 60, state, stateT: 0, shroud: 1 };
      g.foes.push(f);
      return f;
    },
    turn(f, state) {
      f.state = state;
      f.stateT = 0;
      if (state !== 'walk') say({ type: 'foe', what: state, id: f.id, at: { x: f.x, y: f.y, z: f.z } });
    },
  };
}
export type View = 'shoulder' | 'mid' | 'gun' | 'near' | 'side' | 'low' | 'front';
let view: View = 'shoulder';

function camera(): void {
  const { p, anomaly: a } = world.g;
  const { camera: c } = stage;
  const look = world.g.foes[0] ?? a;
  if (view === 'shoulder') {
    const s = Math.sin(p.yaw);
    const k = Math.cos(p.yaw);
    c.position.set(p.x + s * 1.5 + k * 0.42, p.y + 1.62, p.z + k * 1.5 - s * 0.42);
    c.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    return;
  }
  if (view === 'gun') {
    // beside the right wall, close to what is shot at
    c.position.set(0.5, 1.45, -1.6);
    c.lookAt(1.1, 0.95, -4.4);
    return;
  }
  const away = {
    mid: [0.5, 1.45, 2.7],
    near: [0.35, 1.7, 1.9],
    front: [0, 1.3, 3.6],
    side: [2.6, 1.5, 1.6],
    low: [-0.7, 0.35, 2.1],
  }[view];
  const x = Math.max(-1.45, Math.min(1.45, look.x + away[0]));
  c.position.set(x, away[1], look.z + away[2]);
  c.lookAt(look.x, view === 'near' ? 1.6 : view === 'low' ? 1.25 : 1.05, look.z);
}
function start(m: Moment): void {
  moment = m;
  t = 0;
  slowest = 0;
  world = newWorld(m.kind);
  moment.start(world);
}
let slowest = 0; // ms, the longest update of the moment: its first, which builds the anomaly
let cost = 0; // ms a frame, smoothed
function step(dt: number): void {
  const { g } = world;
  g.t += dt;
  t += dt;
  g.anomaly.stateT += dt;
  for (const f of g.foes) f.stateT += dt;
  moment.tick?.(world, t, dt);
  room.light(g.p);
  camera();
  const from = performance.now();
  for (const p of parts) p.update(g, dt);
  slowest = Math.max(slowest, performance.now() - from);
  cost += (performance.now() - from - cost) * 0.05;
}
const bar = document.getElementById('bar') as HTMLDivElement;
const stats = document.createElement('span');
for (const m of MOMENTS) {
  const button = document.createElement('button');
  button.textContent = m.name;
  button.onclick = () => start(m);
  bar.append(button);
}
for (const v of ['shoulder', 'mid', 'near', 'side', 'low', 'front'] as View[]) {
  const button = document.createElement('button');
  button.textContent = v;
  button.onclick = () => {
    view = v;
  };
  bar.append(button);
}
bar.append(stats);
const report = (): { calls: number; triangles: number; ms: number } => ({
  calls: room.renderer.info.render.calls,
  triangles: room.renderer.info.render.triangles,
  ms: cost,
});
let held = false;
let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (held) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  stage.render(dt);
  const r = report();
  stats.textContent = `${r.calls} calls ${(r.triangles / 1000) | 0}k tri ${r.ms.toFixed(2)} ms  t ${t.toFixed(1)}`;
}
start(MOMENTS.find(m => m.name === new URLSearchParams(location.search).get('m')) ?? MOMENTS[0]);
requestAnimationFrame(frame);

declare global {
  interface Window {
    dev: {
      shoot: (name: string, times: number[], from?: View) => string[];
      report: typeof report;
      own: () => { calls: number; triangles: number; made: number; slowest: number }; // what the haunts and the effects add
      bench: () => { mean: number; worst: number };
    };
  }
}
window.dev = {
  shoot(name, times, from = 'shoulder') {
    held = true;
    view = from;
    const m = MOMENTS.find(q => q.name === name);
    if (!m) throw new Error(`no moment ${name}`);
    start(m);
    return times.map(until => {
      while (t < until - 1e-6) step(1 / 60);
      stage.render(1 / 60);
      return canvas.toDataURL('image/jpeg', 0.92);
    });
  },
  report,
  own() {
    const all = report();
    const mine = stage.scene.children.filter(c => !before.has(c) && c.visible);
    for (const c of mine) c.visible = false;
    stage.render(0);
    const bare = report();
    for (const c of mine) c.visible = true;
    return { calls: all.calls - bare.calls, triangles: all.triangles - bare.triangles, made, slowest };
  },
  bench() {
    // the moment goes on as it does on the page, so shots and falls are part of the time
    let sum = 0;
    let worst = 0;
    for (let i = 0; i < 600; i++) {
      const from = performance.now();
      step(1 / 60);
      const ms = performance.now() - from;
      sum += ms;
      worst = Math.max(worst, ms);
    }
    return { mean: sum / 600, worst };
  },
};
