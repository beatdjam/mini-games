// The pixel-effect prototypes, switched on only in the development page (?dev&fx=pixel1|pixel2|pixel3). Pixel 1 draws
// numbers with a small bitmap font; pixel 2 also draws the stage's effects on a low-resolution canvas scaled up with
// nearest neighbour; pixel 3 snaps the effects to the low-resolution pixel grid. Everything here is provisional (仮).
import { devToolsEnabled } from '../app/dev.ts';
import { PIXEL_FX_VIEW, STAGE_VIEW } from '../../data/view.ts';

export type PixelFxMode = 'pixel1' | 'pixel2' | 'pixel3';

export function pixelFxMode(): PixelFxMode | null {
  if (!devToolsEnabled()) return null;
  const value = new URLSearchParams(location.search).get('fx');
  return value === 'pixel1' || value === 'pixel2' || value === 'pixel3' ? value : null;
}

export function pixelEffectsEnabled(mode: PixelFxMode | null): mode is 'pixel2' | 'pixel3' {
  return mode === 'pixel2' || mode === 'pixel3';
}

// A 5x7 bitmap font for the numbers and signs. Every glyph is seven rows of five dots. Everything here is provisional
// (仮).
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
const GLYPH_WIDTH = 5;
const GLYPH_HEIGHT = 7;

// A floating number drawn from the bitmap glyphs at an integer scale, with a one-dot dark outline.
export function bitmapNumberCanvas(text: string, color: string, scale: number): HTMLCanvasElement {
  const gap = PIXEL_FX_VIEW.glyphGap;
  const margin = PIXEL_FX_VIEW.outlineDots;
  const chars = [...text].filter(ch => GLYPHS[ch] !== undefined);
  const columns = chars.length * (GLYPH_WIDTH + gap) - (chars.length ? gap : 0);
  const gridW = Math.max(1, columns) + margin * 2;
  const gridH = GLYPH_HEIGHT + margin * 2;
  const filled = new Uint8Array(gridW * gridH);
  let ox = margin;
  for (const ch of chars) {
    const rows = GLYPHS[ch];
    if (rows) {
      for (let y = 0; y < GLYPH_HEIGHT; y++) {
        for (let x = 0; x < GLYPH_WIDTH; x++) {
          if (rows[y]?.[x] === '1') filled[(y + margin) * gridW + ox + x] = 1;
        }
      }
    }
    ox += GLYPH_WIDTH + gap;
  }
  const canvas = document.createElement('canvas');
  const cssW = gridW * scale;
  const cssH = gridH * scale;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.style.display = 'block';
  canvas.style.imageRendering = 'pixelated';
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const cellW = canvas.width / gridW;
  const cellH = canvas.height / gridH;
  const cell = (x: number, y: number): void => {
    const x0 = Math.round(x * cellW);
    const x1 = Math.round((x + 1) * cellW);
    const y0 = Math.round(y * cellH);
    const y1 = Math.round((y + 1) * cellH);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  ctx.fillStyle = PIXEL_FX_VIEW.ink;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (filled[y * gridW + x]) continue;
      let near = false;
      for (let dy = -margin; dy <= margin && !near; dy++) {
        for (let dx = -margin; dx <= margin && !near; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < gridW && ny < gridH && filled[ny * gridW + nx]) near = true;
        }
      }
      if (near) cell(x, y);
    }
  }
  ctx.fillStyle = color;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) if (filled[y * gridW + x]) cell(x, y);
  }
  return canvas;
}

interface Point {
  x: number;
  y: number;
}

export interface PixelCastRing {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface PixelReachRing {
  x: number;
  y: number;
  rx: number;
  ry: number;
  color: string;
  alpha: number;
}

export interface PixelSpark {
  x: number;
  y: number;
  r: number;
  color: string;
  start: number;
}

interface PixelPersistentLine {
  from: Point;
  to: Point;
  color: string;
  alpha: number;
}

interface PixelTransient {
  kind: 'shot' | 'line' | 'slash';
  from: Point;
  to: Point;
  color: string;
  start: number;
  duration: number;
}

function parseHex(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 255, Number.isFinite(g) ? g : 255, Number.isFinite(b) ? b : 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const m = (x: number, y: number): number => Math.round(x + (y - x) * Math.max(0, Math.min(1, t)));
  return `rgb(${m(ar, br)},${m(ag, bg)},${m(ab, bb)})`;
}

function darkStep(color: string): string {
  return mixHex(color, PIXEL_FX_VIEW.ink, PIXEL_FX_VIEW.darkMix);
}

function lightStep(color: string): string {
  return mixHex(color, PIXEL_FX_VIEW.core, PIXEL_FX_VIEW.lightMix);
}

// The effect layer: one small canvas over the fight screen whose pixels are enlarged with nearest neighbour, plus the
// live shapes and their timers. It draws only flat colour steps, with no blur or gradient.
export class PixelFxLayer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private frame = 0;
  private transients: PixelTransient[] = [];
  private castLines: PixelPersistentLine[] = [];
  private tauntLines: PixelPersistentLine[] = [];
  private castRings: PixelCastRing[] = [];
  private reachRings: PixelReachRing[] = [];
  private sparks: readonly PixelSpark[] = [];
  private stageOffset: Point = { x: 0, y: 0 };

  constructor(
    private readonly overlay: HTMLElement,
    private readonly mode: 'pixel2' | 'pixel3',
  ) {}

  attach(): void {
    if (this.canvas && this.canvas.isConnected) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel-fx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.overlay.prepend(canvas);
  }

  detach(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.canvas?.remove();
    this.canvas = null;
    this.ctx = null;
    this.transients = [];
    this.castLines = [];
    this.tauntLines = [];
    this.castRings = [];
    this.reachRings = [];
    this.sparks = [];
  }

  setCastLines(lines: { from: Point; to: Point; color: string }[]): void {
    this.castLines = lines.map(line => ({ ...line, alpha: 1 }));
    this.requestDraw(performance.now());
  }

  setTauntLines(lines: { from: Point; to: Point; color: string; alpha: number }[]): void {
    this.tauntLines = lines.map(line => ({ ...line }));
    this.requestDraw(performance.now());
  }

  setStageEffects(
    castRings: PixelCastRing[],
    reachRings: PixelReachRing[],
    sparks: readonly PixelSpark[],
    offset: Point,
    now: number,
  ): void {
    this.castRings = castRings;
    this.reachRings = reachRings;
    this.sparks = sparks;
    this.stageOffset = offset;
    this.requestDraw(now);
  }

  addShot(from: Point, to: Point, color: string, duration: number): void {
    this.addTransient({ kind: 'shot', from, to, color, start: performance.now(), duration });
  }

  addLine(from: Point, to: Point, color: string, duration: number): void {
    this.addTransient({ kind: 'line', from, to, color, start: performance.now(), duration });
  }

  addSlash(from: Point, to: Point, color: string, duration: number): void {
    this.addTransient({ kind: 'slash', from, to, color, start: performance.now(), duration });
  }

  private addTransient(fx: PixelTransient): void {
    this.transients.push(fx);
    this.startLoop();
  }

  private startLoop(): void {
    if (this.frame) return;
    const step = (now: number): void => {
      this.frame = 0;
      this.draw(now);
      if (this.transients.length) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private requestDraw(now: number): void {
    if (this.frame) return;
    this.draw(now);
  }

  private align(value: number): number {
    return this.mode === 'pixel3' ? Math.round(value) : value;
  }

  private draw(now: number): void {
    this.attach();
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;
    const rect = this.overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const w = Math.max(1, Math.ceil(rect.width / PIXEL_FX_VIEW.lowResDivisor));
    const h = Math.max(1, Math.ceil(rect.height / PIXEL_FX_VIEW.lowResDivisor));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const sx = w / rect.width;
    const sy = h / rect.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    const aligned = this.mode === 'pixel3';
    for (const line of this.tauntLines) {
      ctx.globalAlpha = line.alpha;
      this.drawLine(ctx, line.from.x * sx, line.from.y * sy, line.to.x * sx, line.to.y * sy, line.color, 1, aligned);
    }
    for (const line of this.castLines) {
      ctx.globalAlpha = 1;
      this.drawLine(ctx, line.from.x * sx, line.from.y * sy, line.to.x * sx, line.to.y * sy, line.color, 1, aligned);
    }
    ctx.globalAlpha = 1;

    for (const ring of this.castRings) {
      const x = (ring.x + this.stageOffset.x) * sx;
      const y = (ring.y + this.stageOffset.y) * sy;
      const r = ring.r * sx;
      this.drawRing(ctx, x, y, r, r, ring.color, 0.85, true, sx);
    }
    for (const ring of this.reachRings) {
      const x = (ring.x + this.stageOffset.x) * sx;
      const y = (ring.y + this.stageOffset.y) * sy;
      this.drawRing(ctx, x, y, ring.rx * sx, ring.ry * sy, ring.color, ring.alpha, false, sx);
    }
    for (const spark of this.sparks) {
      const p = (now - spark.start) / (STAGE_VIEW.sparkSec * 1000);
      if (p < 0 || p >= 1) continue;
      const x = (spark.x + this.stageOffset.x) * sx;
      const y = (spark.y + this.stageOffset.y) * sy;
      const r = spark.r * sx * (0.6 + p * 0.8);
      this.drawSpark(ctx, x, y, r, spark.color, 1 - p);
    }

    for (const fx of this.transients) {
      this.drawTransient(ctx, fx, now, sx, sy);
    }
    ctx.globalAlpha = 1;
    this.transients = this.transients.filter(fx => now - fx.start < fx.duration);
  }

  private drawTransient(ctx: CanvasRenderingContext2D, fx: PixelTransient, now: number, sx: number, sy: number): void {
    const raw = Math.max(0, Math.min(1, (now - fx.start) / fx.duration));
    if (raw >= 1) return;
    const x1 = fx.from.x * sx;
    const y1 = fx.from.y * sy;
    const x2 = fx.to.x * sx;
    const y2 = fx.to.y * sy;
    ctx.globalAlpha = 1;
    if (fx.kind === 'shot') {
      const eased = raw * raw;
      const x = x1 + (x2 - x1) * eased;
      const y = y1 + (y2 - y1) * eased;
      const radius = PIXEL_FX_VIEW.shotRadiusPx * sx * (0.7 + 0.3 * eased);
      this.drawOrb(ctx, x, y, radius, fx.color);
      return;
    }
    const eased = 1 - (1 - raw) * (1 - raw);
    ctx.globalAlpha = 1 - eased;
    const aligned = this.mode === 'pixel3';
    if (fx.kind === 'line') {
      this.drawLine(ctx, x1, y1, x2, y2, fx.color, 1, aligned);
      return;
    }
    const scale = 0.6 + 0.4 * eased;
    const ex = x1 + (x2 - x1) * scale;
    const ey = y1 + (y2 - y1) * scale;
    this.drawLine(ctx, x1, y1, ex, ey, darkStep(fx.color), aligned ? 3 : 2, aligned);
    this.drawLine(ctx, x1, y1, ex, ey, fx.color, aligned ? 1 : 1, aligned);
  }

  private drawLine(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    thickness: number,
    aligned: boolean,
  ): void {
    if (!aligned) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(this.align(x1), this.align(y1));
      ctx.lineTo(this.align(x2), this.align(y2));
      ctx.stroke();
      return;
    }
    ctx.fillStyle = color;
    const xa = Math.round(x1);
    const ya = Math.round(y1);
    const xb = Math.round(x2);
    const yb = Math.round(y2);
    const dx = Math.abs(xb - xa);
    const dy = Math.abs(yb - ya);
    const steps = Math.max(dx, dy);
    if (steps === 0) {
      ctx.fillRect(xa, ya, thickness, thickness);
      return;
    }
    for (let i = 0; i <= steps; i++) {
      const x = xa + Math.round(((xb - xa) * i) / steps);
      const y = ya + Math.round(((yb - ya) * i) / steps);
      ctx.fillRect(x, y, thickness, thickness);
    }
  }

  private drawOrb(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
    const dark = darkStep(color);
    const light = lightStep(color);
    if (this.mode === 'pixel3') {
      const ix = Math.round(x);
      const iy = Math.round(y);
      const core = lightStep(color);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const corner = Math.abs(dx) === 1 && Math.abs(dy) === 1;
          ctx.fillStyle =
            dx === 0 && dy === 0 ? core : corner ? PIXEL_FX_VIEW.ink : Math.abs(dx) + Math.abs(dy) === 1 ? color : dark;
          ctx.fillRect(ix + dx, iy + dy, 1, 1);
        }
      }
      return;
    }
    const r = this.align(radius);
    ctx.fillStyle = PIXEL_FX_VIEW.ink;
    ctx.fillRect(this.align(x - r), this.align(y - r), this.align(r * 2), this.align(r * 2));
    ctx.fillStyle = dark;
    ctx.fillRect(this.align(x - r * 0.75), this.align(y - r * 0.75), this.align(r * 1.5), this.align(r * 1.5));
    ctx.fillStyle = color;
    ctx.fillRect(this.align(x - r * 0.45), this.align(y - r * 0.45), this.align(r * 0.9), this.align(r * 0.9));
    ctx.fillStyle = light;
    ctx.fillRect(this.align(x - r * 0.2), this.align(y - r * 0.2), this.align(r * 0.4), this.align(r * 0.4));
  }

  private drawRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    alpha: number,
    dashed: boolean,
    sx: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (this.mode === 'pixel3') {
      const cxr = Math.round(cx);
      const cyr = Math.round(cy);
      const rxr = Math.max(1, Math.round(rx));
      const ryr = Math.max(1, Math.round(ry));
      const threshold = Math.max(1 / rxr, 1 / ryr) * 0.85;
      const dash = Math.max(1, 6 * sx);
      const gap = Math.max(1, 5 * sx);
      const cycle = dash + gap;
      ctx.fillStyle = color;
      for (let py = cyr - ryr - 1; py <= cyr + ryr + 1; py++) {
        for (let px = cxr - rxr - 1; px <= cxr + rxr + 1; px++) {
          const nx = (px + 0.5 - cxr) / rxr;
          const ny = (py + 0.5 - cyr) / ryr;
          const d = Math.hypot(nx, ny);
          if (Math.abs(d - 1) > threshold) continue;
          if (dashed) {
            const angle = Math.atan2(ny, nx);
            const arc = ((angle + Math.PI) / (Math.PI * 2)) * Math.PI * 2 * Math.max(rxr, ryr);
            if (arc % cycle > dash) continue;
          }
          ctx.fillRect(px, py, 1, 1);
        }
      }
      ctx.restore();
      return;
    }
    const x = this.align(cx);
    const y = this.align(cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    if (dashed) ctx.setLineDash([6 * sx, 5 * sx]);
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(1, this.align(rx)), Math.max(1, this.align(ry)), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSpark(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (this.mode === 'pixel3') {
      const ix = Math.round(x);
      const iy = Math.round(y);
      const radius = Math.max(1, r);
      const inside = (dx: number, dy: number): boolean => {
        const rr = Math.hypot(dx, dy);
        if (rr > radius + 1) return false;
        const angle = Math.atan2(dy, dx);
        const sector = ((Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 16) % 16) + 16) % 16;
        const limit = sector % 2 === 0 ? radius : radius * 0.35;
        return rr <= limit;
      };
      const dark = darkStep(color);
      const light = lightStep(color);
      const bound = Math.ceil(radius) + 1;
      for (let dy = -bound; dy <= bound; dy++) {
        for (let dx = -bound; dx <= bound; dx++) {
          const rr = Math.hypot(dx, dy);
          if (inside(dx, dy)) {
            ctx.fillStyle = rr <= radius * 0.22 ? PIXEL_FX_VIEW.core : rr <= radius * 0.55 ? light : color;
            ctx.fillRect(ix + dx, iy + dy, 1, 1);
            continue;
          }
          let edge = false;
          for (let oy = -1; oy <= 1 && !edge; oy++) {
            for (let ox = -1; ox <= 1 && !edge; ox++) {
              if ((ox !== 0 || oy !== 0) && inside(dx + ox, dy + oy)) edge = true;
            }
          }
          if (edge) {
            ctx.fillStyle = dark;
            ctx.fillRect(ix + dx, iy + dy, 1, 1);
          }
        }
      }
      ctx.restore();
      return;
    }
    ctx.translate(this.align(x), this.align(y));
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const rr = i % 2 === 0 ? r : r * 0.35;
      const px = Math.cos(angle) * rr;
      const py = Math.sin(angle) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = darkStep(color);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = lightStep(color);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PIXEL_FX_VIEW.core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
