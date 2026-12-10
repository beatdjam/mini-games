// Code-drawn silhouettes for the battle stage. Every enemy kind has one draw function and a size factor; a new kind
// must add an entry here (the table is a Record, so a missing kind is a type error). Everything here is provisional (仮).
import type { EnemyKind } from '../data/types.ts';

const INK = '#120d0a';

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, ((n >> 16) & 255) * k));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 255) * k));
  const b = Math.min(255, Math.max(0, (n & 255) * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// A body: a base color, a dark outline and a gradient that reads as the lantern light from the lower right.
function body(ctx: CanvasRenderingContext2D, path: () => void, base: string, h: number): void {
  const g = ctx.createLinearGradient(-h * 0.4, -h, h * 0.4, 0);
  g.addColorStop(0, shade(base, 0.55));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, 1.35));
  ctx.fillStyle = g;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, h * 0.025);
  ctx.lineJoin = 'round';
  path();
  ctx.fill();
  ctx.stroke();
}

function eyes(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 4;
  ctx.fillStyle = color;
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function wolf(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 1.5;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.45, 0);
      ctx.lineTo(-w * 0.38, -h * 0.45);
      ctx.quadraticCurveTo(-w * 0.5, -h * 0.75, -w * 0.3, -h * 0.72);
      ctx.lineTo(-w * 0.2, -h * 0.98);
      ctx.lineTo(-w * 0.1, -h * 0.78);
      ctx.lineTo(w * 0.1, -h * 0.78);
      ctx.lineTo(w * 0.2, -h * 0.98);
      ctx.lineTo(w * 0.3, -h * 0.72);
      ctx.quadraticCurveTo(w * 0.5, -h * 0.75, w * 0.38, -h * 0.45);
      ctx.lineTo(w * 0.45, 0);
      ctx.lineTo(w * 0.2, -h * 0.08);
      ctx.lineTo(0, -h * 0.25);
      ctx.lineTo(-w * 0.2, -h * 0.08);
      ctx.closePath();
    },
    '#6b6f78',
    h,
  );
  ctx.fillStyle = '#2a2a30';
  ctx.beginPath();
  ctx.moveTo(-w * 0.08, -h * 0.4);
  ctx.lineTo(w * 0.08, -h * 0.4);
  ctx.lineTo(0, -h * 0.28);
  ctx.fill();
  eyes(
    ctx,
    [
      [-w * 0.14, -h * 0.55],
      [w * 0.14, -h * 0.55],
    ],
    h * 0.035,
    '#ffd25a',
  );
}

function harpy(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 1.9;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.25);
      ctx.quadraticCurveTo(-w * 0.25, -h * 0.9, -w * 0.5, -h * 0.75);
      ctx.lineTo(-w * 0.38, -h * 0.62);
      ctx.lineTo(-w * 0.46, -h * 0.55);
      ctx.lineTo(-w * 0.3, -h * 0.48);
      ctx.lineTo(-w * 0.12, -h * 0.35);
      ctx.lineTo(-w * 0.08, -h * 0.05);
      ctx.lineTo(0, -h * 0.12);
      ctx.lineTo(w * 0.08, -h * 0.05);
      ctx.lineTo(w * 0.12, -h * 0.35);
      ctx.lineTo(w * 0.3, -h * 0.48);
      ctx.lineTo(w * 0.46, -h * 0.55);
      ctx.lineTo(w * 0.38, -h * 0.62);
      ctx.lineTo(w * 0.5, -h * 0.75);
      ctx.quadraticCurveTo(w * 0.25, -h * 0.9, 0, -h * 0.25);
      ctx.closePath();
    },
    '#5f8a6c',
    h,
  );
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.58, h * 0.12, h * 0.16, 0, 0, Math.PI * 2);
    },
    '#c9a27a',
    h,
  );
  eyes(
    ctx,
    [
      [-h * 0.05, -h * 0.6],
      [h * 0.05, -h * 0.6],
    ],
    h * 0.025,
    '#ff5c5c',
  );
}

function shaman(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 0.7;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.quadraticCurveTo(-w * 0.35, -h * 0.55, -w * 0.18, -h * 0.68);
      ctx.lineTo(0, -h * 1.0);
      ctx.lineTo(w * 0.18, -h * 0.68);
      ctx.quadraticCurveTo(w * 0.35, -h * 0.55, w * 0.5, 0);
      ctx.closePath();
    },
    '#7a4a8c',
    h,
  );
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.66, w * 0.14, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  eyes(
    ctx,
    [
      [-w * 0.05, -h * 0.66],
      [w * 0.05, -h * 0.66],
    ],
    h * 0.02,
    '#ffe28a',
  );
  ctx.strokeStyle = '#8b6a3e';
  ctx.lineWidth = h * 0.03;
  ctx.beginPath();
  ctx.moveTo(w * 0.55, 0);
  ctx.lineTo(w * 0.62, -h * 0.95);
  ctx.stroke();
  eyes(ctx, [[w * 0.63, -h * 0.98]], h * 0.05, '#ff9f43');
}

function golem(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 1.1;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.32, 0);
      ctx.lineTo(-w * 0.36, -h * 0.3);
      ctx.lineTo(-w * 0.52, -h * 0.35);
      ctx.lineTo(-w * 0.55, -h * 0.72);
      ctx.lineTo(-w * 0.3, -h * 0.82);
      ctx.lineTo(-w * 0.18, -h * 1.0);
      ctx.lineTo(w * 0.18, -h * 1.0);
      ctx.lineTo(w * 0.3, -h * 0.82);
      ctx.lineTo(w * 0.55, -h * 0.72);
      ctx.lineTo(w * 0.52, -h * 0.35);
      ctx.lineTo(w * 0.36, -h * 0.3);
      ctx.lineTo(w * 0.32, 0);
      ctx.lineTo(w * 0.06, 0);
      ctx.lineTo(0, -h * 0.18);
      ctx.lineTo(-w * 0.06, 0);
      ctx.closePath();
    },
    '#8a7a5e',
    h,
  );
  ctx.strokeStyle = 'rgba(18,13,10,0.6)';
  ctx.lineWidth = h * 0.012;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * 0.75);
  ctx.lineTo(-w * 0.05, -h * 0.55);
  ctx.lineTo(-w * 0.15, -h * 0.4);
  ctx.moveTo(w * 0.25, -h * 0.6);
  ctx.lineTo(w * 0.1, -h * 0.45);
  ctx.stroke();
  eyes(
    ctx,
    [
      [-w * 0.08, -h * 0.88],
      [w * 0.08, -h * 0.88],
    ],
    h * 0.03,
    '#7fe0ff',
  );
}

function brute(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 1.0;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, 0);
      ctx.lineTo(-w * 0.35, -h * 0.45);
      ctx.quadraticCurveTo(-w * 0.62, -h * 0.55, -w * 0.48, -h * 0.82);
      ctx.quadraticCurveTo(-w * 0.2, -h * 0.9, -w * 0.12, -h * 1.0);
      ctx.lineTo(w * 0.12, -h * 1.0);
      ctx.quadraticCurveTo(w * 0.2, -h * 0.9, w * 0.48, -h * 0.82);
      ctx.quadraticCurveTo(w * 0.62, -h * 0.55, w * 0.35, -h * 0.45);
      ctx.lineTo(w * 0.3, 0);
      ctx.closePath();
    },
    '#9a5a42',
    h,
  );
  eyes(
    ctx,
    [
      [-w * 0.06, -h * 0.9],
      [w * 0.06, -h * 0.9],
    ],
    h * 0.025,
    '#ffd25a',
  );
  ctx.fillStyle = '#5a4a3a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = h * 0.02;
  ctx.beginPath();
  ctx.rect(w * 0.45, -h * 1.05, w * 0.18, h * 0.55);
  ctx.fill();
  ctx.stroke();
}

function revenant(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 0.8;
  ctx.save();
  ctx.globalAlpha = 0.9;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.quadraticCurveTo(w * 0.55, -h * 0.9, w * 0.45, -h * 0.35);
      ctx.lineTo(w * 0.3, -h * 0.05);
      ctx.lineTo(w * 0.15, -h * 0.2);
      ctx.lineTo(0, 0);
      ctx.lineTo(-w * 0.15, -h * 0.2);
      ctx.lineTo(-w * 0.3, -h * 0.05);
      ctx.lineTo(-w * 0.45, -h * 0.35);
      ctx.quadraticCurveTo(-w * 0.55, -h * 0.9, 0, -h);
      ctx.closePath();
    },
    '#5c6a8a',
    h,
  );
  ctx.restore();
  ctx.fillStyle = '#0a0812';
  ctx.beginPath();
  ctx.ellipse(-w * 0.12, -h * 0.72, w * 0.08, h * 0.06, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.12, -h * 0.72, w * 0.08, h * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  eyes(
    ctx,
    [
      [-w * 0.12, -h * 0.72],
      [w * 0.12, -h * 0.72],
    ],
    h * 0.02,
    '#b48cff',
  );
}

// A plain soldier: a boxy body, a round helm and a spear, with a small shield on the left.
function grunt(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 0.78;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, 0);
      ctx.lineTo(-w * 0.36, -h * 0.42);
      ctx.lineTo(-w * 0.24, -h * 0.72);
      ctx.lineTo(-w * 0.12, -h * 0.8);
      ctx.lineTo(w * 0.12, -h * 0.8);
      ctx.lineTo(w * 0.24, -h * 0.72);
      ctx.lineTo(w * 0.36, -h * 0.42);
      ctx.lineTo(w * 0.42, 0);
      ctx.lineTo(w * 0.18, -h * 0.08);
      ctx.lineTo(0, -h * 0.2);
      ctx.lineTo(-w * 0.18, -h * 0.08);
      ctx.closePath();
    },
    '#6a7384',
    h,
  );
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.88, w * 0.2, h * 0.12, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
    },
    '#8a94a6',
    h,
  );
  ctx.fillStyle = '#7b6a4a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = h * 0.018;
  ctx.beginPath();
  ctx.roundRect(-w * 0.56, -h * 0.66, w * 0.22, h * 0.4, h * 0.04);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#8b6a3e';
  ctx.lineWidth = h * 0.028;
  ctx.beginPath();
  ctx.moveTo(w * 0.48, 0);
  ctx.lineTo(w * 0.5, -h * 1.02);
  ctx.stroke();
  eyes(
    ctx,
    [
      [-w * 0.08, -h * 0.76],
      [w * 0.08, -h * 0.76],
    ],
    h * 0.02,
    '#ffb45a',
  );
}

// A hunched corpse: a bent back, long arms, a pale green glow.
function undead(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 0.86;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, 0);
      ctx.lineTo(-w * 0.4, -h * 0.42);
      ctx.quadraticCurveTo(-w * 0.5, -h * 0.66, -w * 0.28, -h * 0.74);
      ctx.quadraticCurveTo(-w * 0.1, -h * 0.8, 0, -h * 0.96);
      ctx.quadraticCurveTo(w * 0.24, -h * 0.82, w * 0.34, -h * 0.7);
      ctx.quadraticCurveTo(w * 0.52, -h * 0.62, w * 0.42, -h * 0.4);
      ctx.lineTo(w * 0.34, 0);
      ctx.lineTo(w * 0.1, -h * 0.06);
      ctx.lineTo(0, -h * 0.18);
      ctx.lineTo(-w * 0.12, -h * 0.06);
      ctx.closePath();
    },
    '#5f7d6a',
    h,
  );
  // Long arms hanging out.
  ctx.strokeStyle = INK;
  ctx.lineWidth = h * 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.58);
  ctx.lineTo(-w * 0.66, -h * 0.24);
  ctx.moveTo(w * 0.32, -h * 0.56);
  ctx.lineTo(w * 0.64, -h * 0.2);
  ctx.stroke();
  ctx.fillStyle = '#0a1410';
  ctx.beginPath();
  ctx.ellipse(-w * 0.07, -h * 0.78, w * 0.06, h * 0.05, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.09, -h * 0.78, w * 0.06, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  eyes(
    ctx,
    [
      [-w * 0.07, -h * 0.78],
      [w * 0.09, -h * 0.78],
    ],
    h * 0.022,
    '#8fe08a',
  );
}

// The wind's large body: broad torn wings, a dark core and a gold lightning line.
function storm(ctx: CanvasRenderingContext2D, h: number): void {
  const w = h * 2.0;
  body(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.2);
      ctx.quadraticCurveTo(-w * 0.28, -h * 0.92, -w * 0.52, -h * 0.8);
      ctx.lineTo(-w * 0.4, -h * 0.66);
      ctx.lineTo(-w * 0.5, -h * 0.56);
      ctx.lineTo(-w * 0.34, -h * 0.5);
      ctx.lineTo(-w * 0.2, -h * 0.36);
      ctx.lineTo(-w * 0.1, -h * 0.08);
      ctx.lineTo(0, -h * 0.16);
      ctx.lineTo(w * 0.1, -h * 0.08);
      ctx.lineTo(w * 0.2, -h * 0.36);
      ctx.lineTo(w * 0.34, -h * 0.5);
      ctx.lineTo(w * 0.5, -h * 0.56);
      ctx.lineTo(w * 0.4, -h * 0.66);
      ctx.lineTo(w * 0.52, -h * 0.8);
      ctx.quadraticCurveTo(w * 0.28, -h * 0.92, 0, -h * 0.2);
      ctx.closePath();
    },
    '#5a6f92',
    h,
  );
  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = h * 0.025;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.05, -h * 0.82);
  ctx.lineTo(w * 0.04, -h * 0.64);
  ctx.lineTo(-w * 0.03, -h * 0.54);
  ctx.lineTo(w * 0.05, -h * 0.36);
  ctx.stroke();
  eyes(
    ctx,
    [
      [-w * 0.05, -h * 0.72],
      [w * 0.05, -h * 0.72],
    ],
    h * 0.026,
    '#9fe6ff',
  );
}

const DRAWERS: Record<EnemyKind, (ctx: CanvasRenderingContext2D, h: number) => void> = {
  grunt,
  wolf,
  harpy,
  shaman,
  golem,
  brute,
  undead,
  storm,
  revenant,
};

// How tall each kind is drawn compared with the row's base height. Everything here is provisional (仮).
export const MONSTER_SCALE: Record<EnemyKind, number> = {
  grunt: 0.9,
  wolf: 0.82,
  harpy: 0.82,
  shaman: 0.96,
  golem: 1.08,
  brute: 1.12,
  undead: 0.94,
  storm: 1.06,
  revenant: 1.04,
};

export function drawMonster(ctx: CanvasRenderingContext2D, kind: EnemyKind, h: number): void {
  DRAWERS[kind](ctx, h);
}

export type EmblemKind = 'sword' | 'bow' | 'staff' | 'lantern';

// A small class emblem for the member cards: a sword, a bow, a staff or a lantern for the cleric.
export function drawEmblem(
  ctx: CanvasRenderingContext2D,
  kind: EmblemKind,
  x: number,
  y: number,
  s: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = s * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'sword') {
    ctx.moveTo(-s * 0.35, s * 0.35);
    ctx.lineTo(s * 0.35, -s * 0.35);
    ctx.moveTo(-s * 0.2, s * 0.05);
    ctx.lineTo(s * 0.05, s * 0.3);
  } else if (kind === 'bow') {
    ctx.arc(-s * 0.1, 0, s * 0.4, -Math.PI / 2.3, Math.PI / 2.3);
    ctx.moveTo(s * 0.06, -s * 0.36);
    ctx.lineTo(s * 0.06, s * 0.36);
    ctx.moveTo(-s * 0.4, 0);
    ctx.lineTo(s * 0.4, 0);
  } else if (kind === 'staff') {
    ctx.moveTo(0, s * 0.4);
    ctx.lineTo(0, -s * 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.3, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rect(-s * 0.18, -s * 0.25, s * 0.36, s * 0.5);
    ctx.moveTo(-s * 0.1, -s * 0.38);
    ctx.lineTo(s * 0.1, -s * 0.38);
  }
  ctx.stroke();
  ctx.restore();
}

export function emblemFor(classKind: string): EmblemKind {
  if (classKind === 'archer') return 'bow';
  if (classKind === 'mage') return 'staff';
  if (classKind === 'cleric') return 'lantern';
  return 'sword';
}

// A hit spark: a sharp star with a dark edge and a bright core, not a soft additive blob.
export function drawSpark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.35;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
