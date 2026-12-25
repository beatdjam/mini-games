// Walks through the school alone, without the rules. WASD and the mouse (click first), shift runs, F the torch,
// L the lamps of the room, 1 and 2 the floors, P props, O the altar.
//   ?at=x,z,level,yaw,pitch &torch=0|1 &lit=room,room|all &body=0 &phone=1 &hud=0 &hurt= &dread= &blink=
import * as THREE from 'three';
import { KUZE } from '../data/school/kuze.ts';
import { LEVEL_HEIGHT } from '../data/school/types.ts';
import { Build } from '../view/geo.ts';
import { phoneQuality, pickQuality } from '../view/quality.ts';
import { createCameraBlock } from '../view/school/cameraBlock.ts';
import { createSchoolView } from '../view/school/schoolView.ts';
import { createStage } from '../view/stage.ts';

const query = new URLSearchParams(location.search);
const number = (key: string, or: number): number => Number(query.get(key) ?? or);
const canvas = document.querySelector<HTMLCanvasElement>('#view');
const info = document.querySelector<HTMLElement>('#info');
if (!canvas || !info) throw new Error('no canvas');
const began = performance.now();
const stage = createStage(canvas, query.has('phone') ? phoneQuality() : pickQuality());
const view = createSchoolView(stage, KUZE);
const block = createCameraBlock(KUZE);
const built = performance.now() - began;

// ---- somebody to look at: about as tall as the heroine
const b = new Build();
b.paint(0x8a2a24, { rough: 0.95 }).lathe(
  [
    [0.2, 0.06],
    [0.2, 0.3],
    [0.17, 0.7],
    [0.14, 0.95],
  ],
  0,
  0,
  0,
  16,
);
b.paint(0xd8d8d0, { rough: 0.95 }).lathe(
  [
    [0.15, 0.92],
    [0.19, 1.15],
    [0.2, 1.32],
    [0.07, 1.42],
  ],
  0,
  0,
  0,
  16,
);
b.paint(0x3a3d34, { rough: 0.8 }).box(0.34, 0.32, 0.26, 0, 1.18, 0, { c: 0.03 });
b.paint(0x1a1718, { rough: 0.5 }).ball(0.11, 0, 1.55, 0.01, { seg: 14 });
b.paint(0x222426, { rough: 0.5, metal: 0.5 }).box(0.05, 0.08, 0.7, 0.2, 1.2, -0.35, { c: 0.01 });
const body = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
body.castShadow = true;
body.receiveShadow = true;
body.visible = query.get('body') !== '0';
const muzzle = new THREE.Object3D();
muzzle.position.set(0.2, 1.2, -0.72);
body.add(muzzle);
stage.scene.add(body);
if (query.get('body') !== '0') stage.holdTorch(muzzle);

const at = (query.get('at') ?? `${KUZE.start.x},${KUZE.start.z},0,0,0`).split(',').map(Number);
const me = { x: at[0], z: at[1], y: (at[2] || 0) * LEVEL_HEIGHT, yaw: at[3] || 0, pitch: at[4] || 0 };
const lit = new Set<string>((query.get('lit') ?? 'office').split(','));
let torch = query.get('torch') !== '0';
Object.assign(stage.feel, { hurt: number('hurt', 0), dread: number('dread', 0), blink: number('blink', 0) });

const keys = new Set<string>();
addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyF') torch = !torch;
  if (e.code === 'Digit1') me.y = 0;
  if (e.code === 'Digit2') me.y = LEVEL_HEIGHT;
  if (e.code === 'KeyL') {
    const id = here();
    if (lit.has(id)) lit.delete(id);
    else lit.add(id);
  }
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('click', () => canvas.requestPointerLock());
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  me.yaw -= e.movementX * 0.0024;
  me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch - e.movementY * 0.0024));
});
const here = (): string =>
  KUZE.rooms.find(r => r.level === (me.y > 3.2 ? 1 : 0) && me.x >= r.x0 && me.x <= r.x1 && me.z >= r.z0 && me.z <= r.z1)
    ?.id ?? '-';

const RADIUS = 0.35;
function blocked(x: number, z: number): boolean {
  const near = (r: { x0: number; z0: number; x1: number; z1: number }, pad: number): boolean =>
    Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)) < RADIUS + pad;
  return (
    KUZE.walls.some(
      w => w.level * LEVEL_HEIGHT + w.high > me.y + 0.3 && w.level * LEVEL_HEIGHT + w.low < me.y + 1.6 && near(w, 0.08),
    ) ||
    KUZE.blocks.some(
      k => k.level * LEVEL_HEIGHT + k.top > me.y + 0.3 && k.level * LEVEL_HEIGHT < me.y + 1.6 && near(k, 0),
    )
  );
}
function ground(): void {
  const s = KUZE.stairs.filter(k => me.x >= k.x0 && me.x <= k.x1 && me.z >= k.z0 && me.z <= k.z1);
  if (!s.length) {
    me.y = me.y > 2.7 ? LEVEL_HEIGHT : 0;
    return;
  }
  const [from, to] = s[0].axis === 'x' ? [s[0].x0, s[0].x1] : [s[0].z0, s[0].z1];
  const part = ((s[0].axis === 'x' ? me.x : me.z) - from) / (to - from);
  me.y = s[0].y0 + (s[0].y1 - s[0].y0) * (s[0].up === 1 ? part : 1 - part);
}
const from = new THREE.Vector3();
const to = new THREE.Vector3();
const times: number[] = [];
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  times.push(now - last);
  if (times.length > 90) times.shift();
  last = now;
  const speed = keys.has('ShiftLeft') ? 4.8 : 2.6;
  const [mx, mz] = [
    Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
    Number(keys.has('KeyS')) - Number(keys.has('KeyW')),
  ];
  if (mx || mz) {
    const long = Math.hypot(mx, mz);
    const [s, c] = [Math.sin(me.yaw), Math.cos(me.yaw)];
    const x = me.x + ((mx * c + mz * s) / long) * speed * dt;
    const z = me.z + ((-mx * s + mz * c) / long) * speed * dt;
    if (!blocked(x, me.z)) me.x = x;
    if (!blocked(me.x, z)) me.z = z;
  }
  if (keys.size || times.length < 3) ground();
  body.position.set(me.x, me.y, me.z);
  body.rotation.y = me.yaw;
  muzzle.rotation.x = me.pitch;
  // over the right shoulder
  const [s, c] = [Math.sin(me.yaw), Math.cos(me.yaw)];
  const eyeFrom = { x: me.x, y: me.y + 1.5, z: me.z };
  if (body.visible) {
    const [side, back] = [0.48, 1.75 * Math.cos(me.pitch)];
    from.set(eyeFrom.x, eyeFrom.y, eyeFrom.z);
    to.set(me.x + c * side + s * back, me.y + 1.56 - Math.sin(me.pitch) * 1.6, me.z - s * side + c * back);
    from.lerp(to, block.reach(from, to));
    stage.camera.position.copy(from);
  } else {
    stage.camera.position.set(eyeFrom.x, eyeFrom.y, eyeFrom.z);
    stage.torchLight.position.set(me.x + c * 0.2, me.y + 1.3, me.z - s * 0.2);
    stage.torchLight.target.position.set(me.x - s * 3, me.y + 1.4 + Math.tan(me.pitch) * 3, me.z - c * 3);
  }
  stage.camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
  stage.lightTorch(torch);
  const all = lit.has('all');
  view.show({ lit: room => KUZE.rooms[room].lamps && (all || lit.has(KUZE.rooms[room].id)), dt });
  stage.render(dt);
  if (info && query.get('hud') !== '0') {
    const mean = times.reduce((a, k) => a + k, 0) / times.length;
    info.textContent = `${here()}  ${me.x.toFixed(1)}, ${me.z.toFixed(1)}  yaw ${me.yaw.toFixed(2)}\n${stage.drawn.calls} calls  ${(stage.drawn.triangles / 1000).toFixed(0)}k triangles  ${view.inSight()} rooms  ${mean.toFixed(1)} ms  built in ${built.toFixed(0)} ms`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// for the pictures taken from outside
Object.assign(window, { school: { me, lit, stage, view, setTorch: (on: boolean) => void (torch = on) } });
