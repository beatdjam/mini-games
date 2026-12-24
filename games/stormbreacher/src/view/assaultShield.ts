// The breaching shield: a middle plate and two wings that fold on hinges. The player sees its back, so that is where
// the frame, the rams and the lamps are. The shapes follow a model the author made with Muse, facing +z with its feet
// at y = 0; `facingNorth` turns them to the game's -z. Only the wings are wider, to cover what the rules say it covers.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { lookRoll } from '../logic/dice.ts';
import { Build, facingNorth, type ShapeOptions } from './geo.ts';

export interface ShieldWing {
  w: THREE.Group;
  s: number; // -1 left, 1 right
}
export interface ShieldModel {
  root: THREE.Group; // its origin is the middle of the plate
  wings: ShieldWing[];
  hm: THREE.MeshBasicMaterial; // the glow of the front as it heats up
  sm: THREE.MeshBasicMaterial[]; // the lamps, from the bottom up
  write: (names: readonly string[], k: number) => void; // in chalk on the front; `k` 0..1: how clearly
}
const TALL = 4.5;
const MIDDLE = 2.24; // width of the middle plate
const WING = 1.8;
const LAMPS = 5;
const QUARTER = Math.PI / 2;
const lying: ShapeOptions = { rz: QUARTER, seg: 8 };

function middleFront(b: Build): void {
  b.box(MIDDLE, TALL, 0.18, COLOR.olive, 0, TALL / 2, 0, { c: 0.05 })
    .box(2, 1.5, 0.1, COLOR.oliveLight, 0, 3.55, 0.13, { rx: -0.05 })
    .box(2, 1.4, 0.1, COLOR.olive, 0, 1.95, 0.13, { rx: 0.04 })
    .box(MIDDLE, 0.42, 0.24, COLOR.oliveDark, 0, 4.26, 0.04, { rx: -0.14 })
    .box(MIDDLE, 0.5, 0.3, COLOR.oliveDark, 0, 0.29, 0.06, { rx: 0.16 })
    .box(0.4, 3.6, 0.08, COLOR.orange, 0, 2.35, 0.17)
    .box(1.1, 0.2, 0.08, COLOR.dark, 0, 3.62, 0.19)
    .box(0.96, 0.09, 0.09, COLOR.steel, 0, 3.62, 0.2);
  b.mirror(s => {
    for (let i = 0; i < 7; i++)
      b.cyl(0.045, 0.045, 0.06, COLOR.steel, s * 1.02, 0.65 + i * 0.56, 0.16, { rx: QUARTER, seg: 6 });
  });
}
function middleFrame(b: Build): void {
  for (const x of [-0.95, -0.32, 0.32, 0.95]) b.box(0.16, 4.1, 0.16, COLOR.oliveDark, x, 2.25, -0.17);
  for (const y of [0.55, 1.65, 2.75, 3.85]) b.box(2.14, 0.16, 0.14, COLOR.oliveDark, 0, y, -0.2);
  b.mirror(s => {
    b.pipe([s * 0.95, 0.62, -0.24], [s * 0.32, 1.58, -0.24], 0.05, COLOR.steel);
    b.pipe([s * 0.95, 3.78, -0.24], [s * 0.32, 2.82, -0.24], 0.05, COLOR.steel);
    // grips
    b.pipe([s * 0.58, 1.85, -0.52], [s * 0.58, 2.75, -0.52], 0.055, COLOR.rubber);
    for (const y of [1.85, 2.75]) b.pipe([s * 0.58, y, -0.52], [s * 0.58, y, -0.24], 0.045, COLOR.steel);
    b.box(0.34, 0.7, 0.08, COLOR.oliveDark, s * 0.58, 1.35, -0.34, { rx: 0.25 });
    b.box(0.36, 0.1, 0.3, COLOR.dark, s * 0.58, 3.05, -0.32);
  });
}
// the power unit, its hoses, and the cylinders that throw the wings open
function middleWorks(b: Build): void {
  b.box(0.62, 1.1, 0.34, COLOR.oliveDark, 0, 1.15, -0.36);
  for (let i = 0; i < 4; i++) b.box(0.5, 0.07, 0.06, COLOR.dark, 0, 0.85 + i * 0.2, -0.55, { rx: 0.5 });
  b.cyl(0.14, 0.14, 0.7, COLOR.steel, 0, 2.15, -0.38).cyl(0.15, 0.15, 0.1, COLOR.orange, 0, 2.42, -0.38);
  b.mirror(s => {
    b.pipe([s * 0.2, 1.7, -0.4], [s * 0.85, 2.6, -0.34], 0.04, COLOR.rubber);
    b.pipe([s * 0.85, 2.6, -0.34], [s * 1.02, 3.3, -0.3], 0.04, COLOR.rubber);
    b.pipe([s * 0.24, 0.75, -0.42], [s * 0.9, 0.62, -0.32], 0.035, COLOR.steel);
    for (const y of [1.15, 3.35]) {
      b.pipe([s * 0.62, y, -0.42], [s * 1.08, y, -0.42], 0.085, COLOR.dark);
      b.cyl(0.11, 0.11, 0.16, COLOR.orange, s * 0.66, y, -0.42, lying);
    }
    for (const y of [0.7, 2.25, 3.8]) b.cyl(0.11, 0.11, 0.72, COLOR.dark, (s * MIDDLE) / 2, y, 0);
  });
}
// from its hinge outwards; `s`: 1 the model's left
function wing(s: number): Build {
  const mid = s * (0.03 + WING / 2);
  const rim = s * (WING - 0.12);
  const b = new Build()
    .box(WING, TALL, 0.14, COLOR.olive, mid, TALL / 2, 0, { c: 0.05 })
    .box(WING - 0.16, 1.5, 0.09, COLOR.oliveLight, mid, 3.55, 0.11, { rx: -0.05 })
    .box(WING - 0.16, 1.4, 0.09, COLOR.olive, mid, 1.95, 0.11, { rx: 0.04 })
    .box(WING, 0.42, 0.2, COLOR.oliveDark, mid, 4.26, 0.03, { rx: -0.14 })
    .box(WING, 0.5, 0.26, COLOR.oliveDark, mid, 0.29, 0.05, { rx: 0.16 })
    .box(0.1, TALL - 0.2, 0.2, COLOR.dark, s * (WING - 0.02), TALL / 2, 0);
  for (let i = 0; i < 7; i++)
    b.cyl(0.045, 0.045, 0.06, COLOR.steel, s * (WING - 0.19), 0.65 + i * 0.56, 0.14, { rx: QUARTER, seg: 6 });
  for (const x of [0.62, 1.2]) b.box(0.15, 4.1, 0.15, COLOR.oliveDark, s * x, 2.25, -0.15);
  for (const y of [0.55, 1.65, 2.75, 3.85]) b.box(WING - 0.08, 0.15, 0.13, COLOR.oliveDark, mid, y, -0.18);
  b.pipe([s * 0.2, 0.62, -0.22], [s * 1.15, 1.58, -0.22], 0.045, COLOR.steel);
  b.pipe([s * 0.2, 3.78, -0.22], [s * 1.15, 2.82, -0.22], 0.045, COLOR.steel);
  for (const y of [1.15, 3.35]) {
    b.pipe([s * 0.55, y, -0.42], [s * -0.28, y, -0.42], 0.05, COLOR.steel);
    b.box(0.18, 0.3, 0.3, COLOR.oliveDark, s * 0.62, y, -0.3);
  }
  b.box(0.26, 2.4, 0.1, COLOR.dark, rim, 2.25, -0.26);
  for (const y of [1.48, 3.02]) b.cyl(0.11, 0.11, 0.72, COLOR.steel, 0, y, 0);
  return b;
}

function heatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2d canvas is not available');
  context.fillStyle = '#000';
  context.fillRect(0, 0, 64, 64);
  context.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = 12 + lookRoll() * 40;
    const y = 12 + lookRoll() * 40;
    const r = 6 + lookRoll() * 14;
    const gradient = context.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(120,120,120,1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}
// The names, in two columns down the middle plate.
function chalk(): { mesh: THREE.Mesh; write: ShieldModel['write'] } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const texture = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MIDDLE * 0.94, TALL * 0.92), mat);
  mesh.position.set(0, TALL / 2, 0.27);
  mesh.visible = false;
  let written = '';
  return {
    mesh,
    write(names, k) {
      mesh.visible = k > 0;
      mat.opacity = k;
      const all = names.join();
      if (!mesh.visible || all === written) return;
      written = all;
      const context = canvas.getContext('2d');
      if (!context) return;
      const rows = Math.ceil(names.length / 2);
      const high = Math.min(150, 980 / Math.max(1, rows));
      const top = (canvas.height - rows * high) / 2;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#f1ece0';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      names.forEach((name, i) => {
        context.save();
        context.translate(i % 2 ? 384 : 128, top + (Math.floor(i / 2) + 0.5) * high);
        context.rotate(((i * 7) % 5) * 0.022 - 0.044); // nobody writes straight on a shield
        context.font = `700 ${Math.round(Math.min(66, high * 0.62))}px "Hiragino Maru Gothic ProN", "Comic Sans MS", sans-serif`;
        context.fillText(name, 0, 0, 236);
        context.restore();
      });
      texture.needsUpdate = true;
    },
  };
}
export function assaultShield(mat: THREE.Material, glow: THREE.Material): ShieldModel {
  const root = new THREE.Group();
  const hm = new THREE.MeshBasicMaterial({
    map: heatTexture(),
    color: 0x000000,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sm = Array.from({ length: LAMPS }, () => new THREE.MeshBasicMaterial({ color: 0x0a0806 }));
  // the parts stand on y = 0, the shield hangs by its middle
  const plate = (b: Build, width: number, x: number): THREE.Group => {
    const group = facingNorth(b, mat, glow);
    const hot = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.96, TALL * 0.94), hm);
    hot.position.set(x, TALL / 2, 0.24);
    group.add(hot);
    group.position.y = -TALL / 2;
    return group;
  };
  const middle = new Build();
  middleFront(middle);
  middleFrame(middle);
  middleWorks(middle);
  const front = plate(middle, MIDDLE, 0);
  const names = chalk();
  front.add(names.mesh);
  root.add(front);
  const lens = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10).rotateX(QUARTER);
  const wings = [-1, 1].map((s): ShieldWing => {
    const w = new THREE.Group();
    w.position.x = (s * MIDDLE) / 2;
    const leaf = plate(wing(-s), WING, -s * (0.03 + WING / 2));
    sm.forEach((lamp, i) => {
      const mesh = new THREE.Mesh(lens, lamp);
      mesh.position.set(-s * (WING - 0.12), 1.35 + i * 0.45, -0.33);
      leaf.add(mesh);
    });
    w.add(leaf);
    root.add(w);
    return { w, s };
  });
  return { root, wings, hm, sm, write: names.write };
}
