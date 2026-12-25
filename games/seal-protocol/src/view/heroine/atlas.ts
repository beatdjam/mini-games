// The one picture the figure wears, painted at the start: her face with open and closed eyes, the paper charms and the
// badge. Everything else shows a white spot of it and takes its colour from the vertices.
import * as THREE from 'three';
import { INK } from './palette.ts';

export interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}
const SIZE = 1024;
const FACE = 512; // px, of each of the two faces
export const FACE_SPAN = 0.16; // m that a face picture covers
export const FACE_MIDDLE = 1.51; // m, its middle height
const EYE_X = 0.0312; // m from the middle of the face
export const EYE_Y = 1.529;
const EYE_SIZE = 1.27;
export const WHITE_UV = 0.45; // u and v of the white spot
const pixels = (x: number, y: number, w: number, h: number): AtlasRect => ({
  u0: x / SIZE,
  u1: (x + w) / SIZE,
  v0: 1 - (y + h) / SIZE,
  v1: 1 - y / SIZE,
});
export const CHARM_RECT = pixels(528, 528, 160, 440);
export const TAG_RECT = pixels(704, 528, 96, 264);
export const BADGE_RECT = pixels(816, 528, 192, 192);
export const LABEL_RECT = pixels(816, 736, 192, 96);

type Ctx = CanvasRenderingContext2D;
// a brush stroke: thick in the middle, pointed at both ends
function brush(c: Ctx, points: [number, number][], width: number, from = 0.25, to = 0.1): void {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const steps = Math.ceil(curve.getLength() / Math.max(1, width * 0.12));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const w = width * Math.min(1, from + t * 5) * Math.min(1, to + (1 - t) * 3);
    c.beginPath();
    c.arc(p.x, p.y, Math.max(0.4, w / 2), 0, Math.PI * 2);
    c.fill();
  }
}

// One eye around (0, 0), its outer corner to +x; px.
function eye(c: Ctx, open: boolean): void {
  const lid: [number, number][] = [
    [-41, 9],
    [-30, -9],
    [-8, -21],
    [16, -19],
    [36, -5],
    [47, 1],
  ];
  if (!open) {
    c.fillStyle = INK.lash;
    const shut: [number, number][] = [
      [-40, 7],
      [-20, 14],
      [6, 16],
      [30, 9],
      [47, 0],
    ];
    brush(c, shut, 8, 0.2, 0.35);
    c.fillStyle = INK.liner;
    brush(
      c,
      [
        [30, 15],
        [42, 9],
        [54, -2],
      ],
      6,
    );
    return;
  }
  const shape = new Path2D();
  shape.moveTo(-41, 9);
  shape.bezierCurveTo(-30, -14, -8, -23, 12, -20);
  shape.bezierCurveTo(28, -16, 38, -6, 44, 1);
  shape.bezierCurveTo(34, 13, 16, 20, 0, 20);
  shape.bezierCurveTo(-16, 20, -30, 16, -41, 9);
  c.save();
  c.clip(shape);
  c.fillStyle = INK.eyeWhite;
  c.fillRect(-60, -40, 120, 80);
  const iris = c.createLinearGradient(0, -22, 0, 22);
  iris.addColorStop(0, INK.irisTop);
  iris.addColorStop(0.55, INK.irisMiddle);
  iris.addColorStop(1, INK.irisLow);
  c.fillStyle = INK.lash;
  c.beginPath();
  c.ellipse(0, -1, 21.5, 23.5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = iris;
  c.beginPath();
  c.ellipse(0, -1, 19, 21, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = INK.pupil;
  c.beginPath();
  c.ellipse(0, -2, 8.5, 10.5, 0, 0, Math.PI * 2);
  c.fill();
  // the lid's shade on the eye
  const shade = c.createLinearGradient(0, -22, 0, 0);
  shade.addColorStop(0, INK.lidShade);
  shade.addColorStop(1, 'rgba(40,20,20,0)');
  c.fillStyle = shade;
  c.fillRect(-60, -40, 120, 42);
  c.restore();
  c.fillStyle = INK.lash;
  brush(c, lid, 10, 0.15, 0.3);
  brush(
    c,
    [
      [33, -7],
      [45, -4],
      [55, -11],
    ],
    6,
    0.8,
  );
  brush(
    c,
    [
      [2, 21],
      [20, 19],
      [38, 9],
    ],
    2.6,
  );
  c.globalAlpha = 0.45;
  brush(
    c,
    [
      [-30, -20],
      [-6, -31],
      [20, -29],
      [40, -16],
    ],
    2.4,
  );
  c.globalAlpha = 1;
  c.fillStyle = INK.liner;
  brush(
    c,
    [
      [36, 8],
      [46, 4],
      [58, -7],
    ],
    6,
    0.4,
  );
}

function face(c: Ctx, open: boolean): void {
  c.fillStyle = INK.skin;
  c.fillRect(0, 0, FACE, FACE);
  const scale = FACE / FACE_SPAN;
  const at = (x: number, y: number): [number, number] => [FACE / 2 + x * scale, FACE / 2 - (y - FACE_MIDDLE) * scale];
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const [px, py] = at(x, y);
    const g = c.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color}00`);
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fillRect(px - r, py - r, r * 2, r * 2);
    c.globalAlpha = 1;
  };
  for (const s of [-1, 1]) {
    glow(s * 0.042, 1.503, 60, INK.blush, 0.36);
    glow(s * 0.03, 1.545, 58, INK.socket, 0.22);
    const [x, y] = at(s * EYE_X, EYE_Y);
    c.save();
    c.translate(x, y);
    c.scale(s * EYE_SIZE, EYE_SIZE);
    eye(c, open);
    c.fillStyle = INK.brow;
    brush(
      c,
      [
        [-36, -45],
        [-8, -53],
        [24, -53],
        [50, -41],
      ],
      8.5,
      0.55,
    );
    c.restore();
  }
  if (open)
    for (const s of [-1, 1]) {
      // both catch the light from the same side
      const [x, y] = at(s * EYE_X, EYE_Y);
      c.fillStyle = INK.glint;
      c.beginPath();
      c.ellipse(x - 8, y - 12, 7, 8.5, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.5;
      c.beginPath();
      c.ellipse(x + 9, y + 11, 4, 4.4, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
  glow(0, 1.494, 17, INK.socket, 0.5);
  for (const s of [-1, 1]) {
    const [x, y] = at(s * 0.0055, 1.4955);
    c.fillStyle = INK.line;
    c.globalAlpha = 0.6;
    c.beginPath();
    c.ellipse(x, y, 4, 1.8, s * 0.4, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }
  const [mx, my] = at(0, 1.4715);
  c.fillStyle = INK.lip;
  c.globalAlpha = 0.75;
  c.beginPath();
  c.moveTo(mx - 41, my);
  c.quadraticCurveTo(mx - 10, my - 12, mx, my - 7);
  c.quadraticCurveTo(mx + 10, my - 12, mx + 41, my);
  c.quadraticCurveTo(mx, my + 24, mx - 41, my);
  c.fill();
  c.globalAlpha = 1;
  c.fillStyle = INK.line;
  brush(
    c,
    [
      [mx - 45, my - 2.5],
      [mx - 12, my + 1.5],
      [mx, my - 0.5],
      [mx + 12, my + 1.5],
      [mx + 45, my - 2.5],
    ],
    3.4,
  );
  glow(0, 1.4585, 16, INK.socket, 0.4);
}

// Strokes in the manner of a seal script; they are not letters of any language.
function charm(c: Ctx, x: number, y: number, w: number, h: number, red: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(w / 160, h / 440);
  c.fillStyle = INK.paper;
  c.fillRect(-20, -20, 200, 480);
  c.strokeStyle = red ? INK.seal : INK.brush;
  c.fillStyle = red ? INK.seal : INK.brush;
  c.lineWidth = 4;
  c.strokeRect(10, 12, 140, 416);
  const line = (points: [number, number][], thick = 11) => brush(c, points, thick, 0.7, 0.35);
  line([
    [36, 48],
    [80, 42],
    [126, 48],
  ]);
  line([
    [80, 26],
    [79, 92],
  ]);
  line([
    [50, 74],
    [80, 70],
    [112, 74],
  ]);
  line([
    [44, 106],
    [80, 100],
    [118, 108],
    [118, 150],
    [80, 158],
    [42, 150],
    [44, 108],
  ]);
  line([
    [80, 104],
    [80, 200],
  ]);
  for (const k of [0, 1, 2]) {
    line(
      [
        [80, 196 + k * 42],
        [42 + k * 3, 212 + k * 42],
        [118 - k * 3, 226 + k * 42],
        [80, 240 + k * 42],
      ],
      9,
    );
  }
  line(
    [
      [80, 318],
      [78, 372],
      [58, 398],
    ],
    13,
  );
  line([
    [80, 340],
    [104, 368],
    [120, 396],
  ]);
  c.fillStyle = INK.seal;
  c.globalAlpha = 0.85;
  c.fillRect(58, 126, 44, 44);
  c.globalAlpha = 1;
  c.fillStyle = INK.paper;
  c.fillRect(66, 134, 28, 5);
  c.fillRect(77, 134, 5, 28);
  c.fillRect(66, 146, 28, 5);
  c.fillRect(66, 157, 28, 5);
  c.restore();
}

// a comma wheel in a ring
function badge(c: Ctx, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.fillStyle = INK.patch;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.strokeStyle = INK.seal;
  c.lineWidth = r * 0.09;
  c.beginPath();
  c.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = INK.seal;
  for (let k = 0; k < 3; k++) {
    c.rotate((Math.PI * 2) / 3);
    c.beginPath();
    c.arc(0, -r * 0.36, r * 0.2, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(-r * 0.2, -r * 0.36);
    c.quadraticCurveTo(-r * 0.16, -r * 0.72, r * 0.3, -r * 0.62);
    c.quadraticCurveTo(r * 0.02, -r * 0.62, r * 0.02, -r * 0.36);
    c.fill();
  }
  c.restore();
}

export function paintAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no 2d canvas');
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, SIZE, SIZE);
  for (const open of [true, false]) {
    c.save();
    c.beginPath();
    c.rect(open ? 0 : FACE, 0, FACE, FACE);
    c.clip();
    c.translate(open ? 0 : FACE, 0);
    face(c, open);
    c.restore();
  }
  charm(c, 528, 528, 160, 440, true);
  charm(c, 704, 528, 96, 264, false);
  badge(c, 912, 624, 96);
  c.fillStyle = INK.patch;
  c.fillRect(816, 736, 192, 96);
  c.fillStyle = INK.seal;
  c.fillRect(828, 750, 14, 68);
  c.fillStyle = INK.brush;
  for (const [k, w] of [130, 96, 112].entries()) c.fillRect(858, 754 + k * 24, w, 12);
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}
