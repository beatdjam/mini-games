// One picture for each floor, seen from above: how the light is kept out under and beside things (red), dust and
// leaves (green), and how much the boards still shine (blue).
import * as THREE from 'three';
import type { Level, School } from '../../data/school/types.ts';
import { dice } from '../geo.ts';

export const AREA = { x: -30, z: -40, w: 60, d: 72 }; // m
const SCALE = 22; // px for each metre

// things that stand on thin legs let some light through
const AIRY = new Set([
  'desk',
  'chair',
  'table',
  'officeDesk',
  'stand',
  'easel',
  'musicChairs',
  'bench',
  'platform',
  'bikes',
  'barrier',
  'umbrella',
  'balls',
  'weather',
]);
export interface Puddle {
  x: number;
  z: number;
  r: number;
}
export const PUDDLES: Record<Level, Puddle[]> = {
  0: [
    { x: 9.4, z: 1.5, r: 0.9 },
    { x: 10.6, z: 1.9, r: 0.5 },
    { x: 19.3, z: -9, r: 1.3 },
  ],
  1: [
    { x: -12.4, z: 1.7, r: 1.3 },
    { x: -11, z: 2.5, r: 0.7 },
    { x: 5.6, z: 1.4, r: 0.8 },
  ],
};

export function paintFloor(school: School, level: Level): THREE.Texture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [AREA.w * SCALE, AREA.d * SCALE];
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no 2d canvas');
  const roll = dice(level + 21);
  const X = (x: number): number => (x - AREA.x) * SCALE;
  const Z = (z: number): number => (z - AREA.z) * SCALE;
  c.fillStyle = 'rgb(255,30,150)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  const rooms = school.rooms.filter(r => r.level === level && r.kind !== 'yard');
  const blot = (x: number, z: number, r: number, color: string, strong: number): void => {
    const g = c.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * SCALE);
    g.addColorStop(0, `rgba(${color},${strong})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(X(x - r), Z(z - r), 2 * r * SCALE, 2 * r * SCALE);
  };
  for (const r of rooms) {
    c.save();
    c.beginPath();
    c.rect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * SCALE, (r.z1 - r.z0) * SCALE);
    c.clip();
    const area = (r.x1 - r.x0) * (r.z1 - r.z0);
    // dust gathers along the walls and in clouds; feet keep the middle clear
    for (let i = 0; i < area * 1.1; i++)
      blot(roll(r.x0, r.x1), roll(r.z0, r.z1), roll(0.2, 1.2), '255,130,70', roll(0.02, 0.2));
    c.lineWidth = 0.5 * SCALE;
    for (let k = 0; k < 4; k++) {
      c.strokeStyle = 'rgba(255,190,40,.13)';
      c.lineWidth = (0.2 + k * 0.28) * SCALE;
      c.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * SCALE, (r.z1 - r.z0) * SCALE);
    }
    if (r.kind === 'corridor') {
      const long = r.x1 - r.x0 > r.z1 - r.z0;
      for (let i = 0; i < 90; i++)
        if (long) blot(roll(r.x0, r.x1), (r.z0 + r.z1) / 2 + roll(-0.7, 0.7), roll(0.4, 1), '255,6,205', 0.35);
        else blot((r.x0 + r.x1) / 2 + roll(-0.6, 0.6), roll(r.z0, r.z1), roll(0.4, 0.9), '255,20,120', 0.3);
    }
    c.restore();
  }
  for (const p of PUDDLES[level])
    for (let i = 0; i < 26; i++) {
      const turn = roll(0, 6.3);
      const far = roll(0, p.r * 0.75);
      const [x, z, r] = [p.x + Math.cos(turn) * far * 1.3, p.z + Math.sin(turn) * far * 0.8, p.r * roll(0.2, 0.42)];
      c.fillStyle = 'rgba(205,0,255,.5)';
      c.beginPath();
      c.ellipse(X(x), Z(z), r * 1.2 * SCALE, r * SCALE, 0, 0, 7);
      c.fill();
    }
  // the dark under the furniture: drawn far off the canvas, so that only its shadow falls here
  const OFF = 5000;
  c.globalCompositeOperation = 'multiply';
  for (const b of school.blocks) {
    if (b.level !== level || b.look === 'tree') continue;
    const airy = AIRY.has(b.look);
    for (const [blur, dark] of [
      [0.34, airy ? 0.38 : 0.62],
      [0.09, airy ? 0.2 : 0.75],
    ]) {
      c.save();
      c.shadowColor = `rgba(0,255,255,${dark})`;
      c.shadowBlur = blur * SCALE * 2;
      c.shadowOffsetX = OFF;
      c.fillStyle = '#000';
      c.fillRect(X(b.x0) - OFF, Z(b.z0), (b.x1 - b.x0) * SCALE, (b.z1 - b.z0) * SCALE);
      c.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
