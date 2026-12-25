// The heroine alone: every move in turn, in studio light, at night, or by her own lamp. Drag to look around.
// `?shot` leaves the page still; a script then calls `heroineShot` for one picture at a fixed moment.
import * as THREE from 'three';
import type { Doing, Player } from '../logic/types.ts';
import { AMMO } from '../data/ids.ts';
import { createHeroine } from '../view/heroine/index.ts';
import type { OutfitId } from '../view/heroine/outfit.ts';

interface Move {
  name: string;
  speed?: number;
  way?: number; // rad, 0 ahead, + left
  crouch?: number;
  aim?: number;
  pitch?: (t: number) => number;
  turn?: (t: number) => number; // yaw
  doing?: Doing;
  long?: number; // doFor
  fire?: boolean;
  bell?: boolean;
  dead?: boolean;
  stop?: number; // s after which she stops
}
const MOVES: Record<string, Move> = {
  stand: { name: '立つ' },
  walk: { name: '歩く', speed: 2.6 },
  back: { name: '下がる', speed: 2.6, way: Math.PI },
  left: { name: '左へ', speed: 2.6, way: Math.PI / 2 },
  right: { name: '右へ', speed: 2.6, way: -Math.PI / 2 },
  run: { name: '走る', speed: 4.8 },
  halt: { name: '走って止まる', speed: 4.8, stop: 1.6 },
  curve: { name: '走って曲がる', speed: 4.8, turn: t => Math.sin(t * 1.6) * 1.4 },
  turn: { name: '振り向く', turn: t => (Math.floor(t / 1.4) % 2) * 2.4 },
  crouch: { name: 'しゃがむ', crouch: 1 },
  sneak: { name: 'しゃがんで歩く', speed: 1.4, crouch: 1 },
  aim: { name: '狙う', aim: 1 },
  aimWalk: { name: '狙って歩く', aim: 1, speed: 1.8 },
  aimUp: { name: '上を狙う', aim: 1, pitch: () => 0.75 },
  aimDown: { name: '下を狙う', aim: 1, pitch: () => -0.7 },
  aimCrouch: { name: 'しゃがんで狙う', aim: 1, crouch: 1 },
  fire: { name: '撃つ', aim: 1, fire: true },
  hip: { name: '腰で撃つ', fire: true },
  reload: { name: '込め直す', doing: 'reload', long: 1.9 },
  heal: { name: '包帯', doing: 'heal', long: 2.5 },
  bell: { name: '鈴', bell: true },
  use: { name: '調べる', doing: 'use', long: 2 },
  chant: { name: '唱える', doing: 'chant', long: 12 },
  stagger: { name: 'よろめく', doing: 'stagger', long: 0.6 },
  dead: { name: '倒れる', dead: true },
};
type Light = 'studio' | 'night' | 'lamp';

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const wall = new THREE.Mesh(
  new THREE.BoxGeometry(14, 3.4, 0.2),
  new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 0.95 }),
);
wall.position.set(0, 1.7, -5);
const grid = new THREE.GridHelper(60, 60, 0x222222, 0x443c34);
grid.position.y = 0.002;
const sky = new THREE.HemisphereLight(0xcfd8e8, 0x4a4038, 0.6);
const key = new THREE.DirectionalLight(0xfff1e0, 2.2);
const side = new THREE.DirectionalLight(0x9fb8e0, 0.8);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1, near: 0.5, far: 14 });
const lamp = new THREE.SpotLight(0xfff0d8, 26, 22, 0.5, 0.55, 1.6);
scene.add(floor, wall, grid, sky, key, key.target, side, lamp, lamp.target);

const heroine = await createHeroine((params.get('outfit') ?? 'miko') as OutfitId);
scene.add(heroine.root);

const newPlayer = (): Player => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  vx: 0,
  vz: 0,
  hp: 100,
  crouch: 0,
  aim: 0,
  sprinting: false,
  torch: true,
  doing: 'none',
  doT: 0,
  doFor: 0,
  ammo: 'ball',
  mag: 30,
  reserve: { ball: 120, salt: 60, iron: 60, paper: 60 },
  nextAmmo: 'paper',
  spread: 0,
  bandages: 2,
  bellT: 9,
  hurtT: 9,
});
let p = newPlayer();
let move: Move = MOVES[params.get('move') ?? 'stand'];
let light: Light = (params.get('light') ?? 'studio') as Light;
let t = 0;
let spent = 0;
let frames = 0;

const PAUSE = 0.9; // s between two goes of something she does
function step(dt: number): void {
  t += dt;
  const moving = move.stop === undefined || t < move.stop;
  const speed = moving ? (move.speed ?? 0) : 0;
  p.yaw = move.turn ? move.turn(t) : 0;
  p.pitch = move.pitch ? move.pitch(t) : 0;
  const way = p.yaw + (move.way ?? 0);
  const gain = 1 - Math.exp(-12 * dt);
  p.vx += (-Math.sin(way) * speed - p.vx) * gain;
  p.vz += (-Math.cos(way) * speed - p.vz) * gain;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.crouch += ((move.crouch ?? 0) - p.crouch) * gain;
  p.aim += ((move.aim ?? 0) - p.aim) * gain;
  p.sprinting = speed > 4;
  p.hp = move.dead && t > 0.4 ? 0 : 100;
  p.hurtT += dt;
  p.bellT = move.bell ? t % 2.2 : 9;
  p.doing = 'none';
  if (move.doing && move.long) {
    const round = t % (move.long + PAUSE);
    if (round < move.long) {
      if (move.doing === 'stagger' && p.doT > round) p.hurtT = 0;
      p.doing = move.doing;
      p.doT = round;
      p.doFor = move.long;
    } else if (move.doing === 'reload' && p.doT > 0) {
      const next = AMMO[(AMMO.indexOf(p.nextAmmo) + 1) % AMMO.length];
      p.ammo = p.nextAmmo;
      p.nextAmmo = next;
      p.doT = 0;
    }
  }
  if (move.fire && Math.floor(t * 11) !== Math.floor((t - dt) * 11) && t % 1.6 < 0.9) {
    // only the kind of the event is read here
    heroine.on({ type: 'shot', ammo: 'ball', from: p, to: p, hit: 'none' }, undefined as never);
  }
  const from = performance.now();
  heroine.pose(p, dt);
  spent += performance.now() - from;
  frames++;
}

const eye = { yaw: 0.45, pitch: 0.12, far: 2.6, high: 1.05 };
const at = new THREE.Vector3();
const way = new THREE.Vector3();
function draw(): void {
  const { innerWidth: w, innerHeight: h } = window;
  renderer.setPixelRatio(params.has('shot') ? 1 : Math.min(2, devicePixelRatio));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  at.set(p.x, p.y + eye.high, p.z);
  // yaw 0 is behind her
  camera.position.set(
    at.x + Math.sin(eye.yaw) * Math.cos(eye.pitch) * eye.far,
    at.y + Math.sin(eye.pitch) * eye.far,
    at.z + Math.cos(eye.yaw) * Math.cos(eye.pitch) * eye.far,
  );
  camera.lookAt(at);
  sky.intensity = light === 'studio' ? 0.75 : light === 'night' ? 0.13 : 0.03;
  key.intensity = light === 'studio' ? 2.3 : light === 'night' ? 0.5 : 0;
  key.color.set(light === 'night' ? 0x8fb0e8 : 0xfff1e0);
  side.intensity = light === 'studio' ? 0.9 : 0;
  lamp.intensity = light === 'studio' ? 0 : 26;
  key.position.set(p.x + 2.5, 5, p.z + (light === 'night' ? -2 : 2.2));
  key.target.position.set(p.x, 0.8, p.z);
  side.position.set(p.x - 4, 2.5, p.z - 2);
  side.target.position.copy(at);
  wall.position.set(p.x, 1.7, p.z - 5);
  heroine.torch.getWorldPosition(lamp.position);
  heroine.torch.getWorldDirection(way).negate();
  lamp.target.position.copy(lamp.position).add(way);
  lamp.target.updateMatrixWorld();
  key.target.updateMatrixWorld();
  scene.background = new THREE.Color(light === 'studio' ? 0x3a3f47 : 0x05070b);
  renderer.render(scene, camera);
}

interface Shot {
  move: string;
  t: number;
  light?: Light;
  yaw?: number;
  pitch?: number;
  far?: number;
  high?: number;
}
declare global {
  interface Window {
    heroineShot: (shot: Shot) => { triangles: number; calls: number; ms: number };
    heroineTrace: (move: string, seconds: number) => number[][];
  }
}
function begin(name: string): void {
  move = MOVES[name];
  if (!move) throw new Error(`no move ${name}`);
  p = newPlayer();
  p.x = Math.random() < 2 ? 1000 : 0; // far from the last picture: the springs start afresh
  heroine.pose(p, 1 / 60);
  p.x = 0;
  t = 0;
}
window.heroineShot = shot => {
  begin(shot.move);
  light = shot.light ?? 'studio';
  eye.yaw = shot.yaw ?? 0;
  eye.pitch = shot.pitch ?? 0.08;
  eye.far = shot.far ?? 2.8;
  eye.high = shot.high ?? 0.9;
  spent = 0;
  frames = 0;
  while (t < shot.t) step(1 / 60);
  draw();
  for (const o of [floor, wall, grid]) o.visible = false;
  draw();
  const { triangles, calls } = renderer.info.render;
  for (const o of [floor, wall, grid]) o.visible = true;
  draw();
  return { triangles, calls, ms: spent / Math.max(1, frames) };
};
// where the ankles are in the world, frame by frame
window.heroineTrace = (name, seconds) => {
  begin(name);
  const out: number[][] = [];
  const foot = new THREE.Vector3();
  while (t < seconds) {
    step(1 / 60);
    const row: number[] = [t];
    for (const bone of ['foot0', 'foot1']) {
      heroine.root.getObjectByName(bone)?.getWorldPosition(foot);
      row.push(foot.x, foot.y, foot.z);
    }
    out.push(row);
  }
  return out;
};

if (!params.has('shot')) {
  const panel = document.querySelector<HTMLDivElement>('#panel');
  const info = document.querySelector<HTMLDivElement>('#info');
  const buttons: [HTMLButtonElement, () => boolean][] = [];
  const button = (text: string, on: () => boolean, press: () => void) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = press;
    buttons.push([b, on]);
    panel?.append(b);
  };
  let tour = !params.has('move');
  button(
    '順に見る',
    () => tour,
    () => (tour = !tour),
  );
  for (const l of ['studio', 'night', 'lamp'] as const)
    button(
      { studio: '明るい', night: '月明かり', lamp: '灯だけ' }[l],
      () => light === l,
      () => (light = l),
    );
  for (const [id, m] of Object.entries(MOVES))
    button(
      m.name,
      () => move === m,
      () => {
        tour = false;
        move = MOVES[id];
        t = 0;
      },
    );
  let drag = false;
  renderer.domElement.onpointerdown = () => (drag = true);
  onpointerup = () => (drag = false);
  onpointermove = e => {
    if (!drag) return;
    eye.yaw -= e.movementX * 0.008;
    eye.pitch = Math.max(-0.4, Math.min(1.4, eye.pitch + e.movementY * 0.006));
  };
  onwheel = e => (eye.far = Math.max(0.5, Math.min(8, eye.far * Math.exp(e.deltaY * 0.001))));
  const TOUR = 4; // s of each move
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    step(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (tour && t > TOUR) {
      const all = Object.values(MOVES);
      move = all[(all.indexOf(move) + 1) % all.length];
      t = 0;
    }
    draw();
    for (const [b, on] of buttons) b.classList.toggle('on', on());
    if (info && frames % 20 === 0)
      info.textContent = `${move.name}\n三角形 ${renderer.info.render.triangles}  描画 ${renderer.info.render.calls}  計算 ${(spent / frames).toFixed(3)} ms`;
  });
} else document.body.dataset.ready = '1';
