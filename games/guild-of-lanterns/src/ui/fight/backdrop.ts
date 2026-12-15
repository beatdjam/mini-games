// The battlefield's background: a pixel-art picture per battlefield, drawn once it is decoded. While it loads the stage
// keeps its dark ground; the code-drawn sky, silhouettes and ground stand in only when the picture cannot be read.
// Everything here is provisional (仮).
import { BATTLE_BACKDROPS, STAGE_VIEW, type BattleBackdrop, type BattleBackdropId } from '../../data/view.ts';
import { imageFor } from '../assets.ts';
import bgYard from '../../../assets/backdrops/bg-yard.png';
import bgForest from '../../../assets/backdrops/bg-forest.png';
import bgHighland from '../../../assets/backdrops/bg-highland.png';
import bgCrypt from '../../../assets/backdrops/bg-crypt.png';
import bgStorm from '../../../assets/backdrops/bg-storm.png';
import bgCave from '../../../assets/backdrops/bg-cave.png';

// One pixel-art picture per battlefield, loaded through Vite. Everything here is provisional (仮).
const BACKDROP_SOURCES: Record<BattleBackdropId, string> = {
  yard: bgYard,
  forest: bgForest,
  highland: bgHighland,
  crypt: bgCrypt,
  storm: bgStorm,
  cave: bgCave,
};

export function backdropSourceUrl(id: BattleBackdropId): string {
  return BACKDROP_SOURCES[id];
}

const decoded = new WeakSet<HTMLImageElement>();
const failed = new WeakSet<HTMLImageElement>();
const preparing = new WeakMap<HTMLImageElement, Promise<void>>();
let codeDraws = 0;

export type BackdropState = 'loading' | 'ready' | 'failed';

function prepareImage(image: HTMLImageElement): Promise<void> {
  let pending = preparing.get(image);
  if (!pending) {
    pending = image.decode().then(
      () => {
        if (image.naturalWidth > 0) decoded.add(image);
        else failed.add(image);
      },
      () => {
        failed.add(image);
      },
    );
    preparing.set(image, pending);
  }
  return pending;
}

export function backdropImage(id: BattleBackdropId): HTMLImageElement {
  const image = imageFor(BACKDROP_SOURCES[id]);
  void prepareImage(image);
  return image;
}

export function prepareBackdrop(id: BattleBackdropId): Promise<void> {
  return prepareImage(backdropImage(id));
}

export function preloadBackdrops(): void {
  for (const id of Object.keys(BACKDROP_SOURCES) as BattleBackdropId[]) void prepareBackdrop(id);
}

export function backdropState(id: BattleBackdropId): BackdropState {
  const image = backdropImage(id);
  if (failed.has(image)) return 'failed';
  if (decoded.has(image)) return 'ready';
  return 'loading';
}

export function backdropReady(id: BattleBackdropId): boolean {
  return backdropState(id) === 'ready';
}

// How many times the code-drawn background has been painted; a page test reads this to see that a loading picture
// leaves the stage's dark ground alone.
export function backdropCodeDrawCount(): number {
  return codeDraws;
}

// The background is drawn once per size and battlefield. A decoded picture fills it; while the picture is still loading
// the canvas stays clear so the dark ground shows through; only a picture that cannot be read falls back to the
// code-drawn sky, silhouettes and ground.
export function buildBackground(id: BattleBackdropId, w: number, h: number, dpr: number): HTMLCanvasElement {
  const backdrop = BATTLE_BACKDROPS[id];
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * dpr));
  canvas.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const state = backdropState(id);
  if (state === 'ready') drawBackdropArt(ctx, backdropImage(id), w, h);
  else if (state === 'failed') drawCodeBackdrop(ctx, backdrop, w, h);
  return canvas;
}

// Scale the picture to cover the stage edge to edge without smoothing, then crop what overflows. A wider stage loses
// the picture's sides; a taller one loses its top, so the ground stays at the stage's bottom.
function drawBackdropArt(ctx: CanvasRenderingContext2D, image: HTMLImageElement, w: number, h: number): void {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sourceWidth = Math.min(image.naturalWidth, w / scale);
  const sourceHeight = Math.min(image.naturalHeight, h / scale);
  const sourceX = (image.naturalWidth - sourceWidth) / 2;
  const sourceY = image.naturalHeight - sourceHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, w, h);
  ctx.fillStyle = STAGE_VIEW.backdropFilm;
  ctx.fillRect(0, 0, w, h);
}

function drawCodeBackdrop(ctx: CanvasRenderingContext2D, backdrop: BattleBackdrop, w: number, h: number): void {
  codeDraws++;
  const horizon = h * STAGE_VIEW.horizonY;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, backdrop.skyTop);
  sky.addColorStop(1, backdrop.skyMid);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  drawFarShapes(ctx, backdrop, w, horizon);
  ctx.fillStyle = backdrop.ground;
  ctx.fillRect(0, horizon, w, h - horizon);
  drawGroundDetail(ctx, backdrop, w, h, horizon);

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, 'rgba(0,0,0,0.35)');
  floor.addColorStop(0.4, 'rgba(0,0,0,0)');
  floor.addColorStop(1, 'rgba(255,180,100,0.08)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  // The party's lanterns make a warm pool low in the middle.
  const pool = ctx.createRadialGradient(w / 2, h * 1.05, 30, w / 2, h * 1.05, w * 0.72);
  pool.addColorStop(0, backdrop.light);
  pool.addColorStop(0.5, 'rgba(255,140,60,0.12)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = backdrop.lightOpacity;
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const fog = ctx.createLinearGradient(0, horizon - h * 0.14, 0, horizon + h * 0.1);
  fog.addColorStop(0, 'rgba(120,130,160,0)');
  fog.addColorStop(0.5, backdrop.fog);
  fog.addColorStop(1, 'rgba(120,130,160,0)');
  ctx.globalAlpha = backdrop.fogOpacity;
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.76);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

// The far shapes stay low-contrast: a wall, a forest, clouds and cliffs, a crypt, lightning or a cave.
function drawFarShapes(ctx: CanvasRenderingContext2D, backdrop: BattleBackdrop, w: number, horizon: number): void {
  ctx.save();
  ctx.fillStyle = backdrop.far;
  ctx.globalAlpha = backdrop.farOpacity;
  if (backdrop.shape === 'wall') {
    for (let i = 0; i < 9; i++) {
      const x = (i * w) / 9;
      const width = w / 9 - 6;
      const height = 80 + ((i * 53) % 70);
      ctx.fillRect(x + 3, horizon - height, width, height);
      // Crenellations on the top.
      for (let j = 0; j < 3; j++) ctx.fillRect(x + 8 + j * (width / 3), horizon - height - 10, width / 5, 10);
    }
  } else if (backdrop.shape === 'forest') {
    for (let i = 0; i < 14; i++) {
      const x = (i * 97 + 40) % w;
      const height = 150 + ((i * 53) % 90);
      tree(ctx, x, horizon, height, w * 0.03);
    }
  } else if (backdrop.shape === 'highland') {
    ctx.restore();
    ctx.save();
    ctx.fillStyle = backdrop.detail;
    ctx.globalAlpha = backdrop.detailOpacity;
    for (let i = 0; i < 7; i++) {
      const x = (i * 151 + 60) % w;
      const y = horizon * (0.16 + ((i * 37) % 42) / 100);
      const rw = w * 0.08 + ((i * 29) % 34);
      const rh = rw * 0.34;
      ctx.beginPath();
      ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
      ctx.ellipse(x - rw * 0.5, y + rh * 0.18, rw * 0.62, rh * 0.8, 0, 0, Math.PI * 2);
      ctx.ellipse(x + rw * 0.45, y + rh * 0.22, rw * 0.56, rh * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = backdrop.far;
    ctx.globalAlpha = backdrop.farOpacity;
    for (let i = 0; i < 5; i++) {
      const x = (i * w) / 4 - w * 0.05;
      const height = 80 + ((i * 61) % 100);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.13, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.13, horizon);
      ctx.closePath();
      ctx.fill();
    }
  } else if (backdrop.shape === 'crypt') {
    for (let i = 0; i < 12; i++) {
      const x = (i * 101 + 50) % w;
      tree(ctx, x, horizon, 130 + ((i * 47) % 80), w * 0.026);
    }
    for (let i = 0; i < 7; i++) {
      const x = (i * 173 + 90) % w;
      ctx.fillRect(x, horizon - 42, 18, 42);
      ctx.beginPath();
      ctx.arc(x + 9, horizon - 42, 9, Math.PI, Math.PI * 2);
      ctx.fill();
      // A candle flame on the tomb.
      ctx.save();
      ctx.fillStyle = backdrop.light;
      ctx.beginPath();
      ctx.arc(x + 9, horizon - 48, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (backdrop.shape === 'storm') {
    for (let i = 0; i < 6; i++) {
      const x = (i * w) / 5;
      const height = 50 + ((i * 43) % 60);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.12, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.12, horizon);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = backdrop.detail;
    ctx.globalAlpha = backdrop.detailOpacity;
    ctx.lineWidth = Math.max(2, w * 0.004);
    for (let i = 0; i < 3; i++) {
      let x = (i * w) / 3 + w * 0.12;
      let y = horizon * 0.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        y += (horizon * 0.74) / 5;
        x += (j % 2 === 0 ? 1 : -1) * w * 0.035;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // A cave: jagged spires from the ground and teeth from the ceiling.
    for (let i = 0; i < 12; i++) {
      const x = (i * 113 + 30) % w;
      const height = 110 + ((i * 61) % 110);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.03, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.03, horizon);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 10; i++) {
      const x = (i * 131 + 20) % w;
      const height = 40 + ((i * 37) % 70);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.02, 0);
      ctx.lineTo(x, height);
      ctx.lineTo(x + w * 0.02, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// The ground's own detail: the cave's underground lake catches the blue-green light.
function drawGroundDetail(
  ctx: CanvasRenderingContext2D,
  backdrop: BattleBackdrop,
  w: number,
  h: number,
  horizon: number,
): void {
  if (backdrop.shape !== 'cave') return;
  ctx.save();
  ctx.fillStyle = backdrop.detail;
  ctx.globalAlpha = backdrop.detailOpacity;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, horizon + (h - horizon) * 0.5, w * 0.42, (h - horizon) * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function tree(ctx: CanvasRenderingContext2D, x: number, ground: number, height: number, halfWidth: number): void {
  ctx.fillRect(x - halfWidth * 0.18, ground - height * 0.55, halfWidth * 0.36, height * 0.55);
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, ground - height * 0.35);
  ctx.lineTo(x, ground - height);
  ctx.lineTo(x + halfWidth, ground - height * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - halfWidth * 0.8, ground - height * 0.1);
  ctx.lineTo(x, ground - height * 0.7);
  ctx.lineTo(x + halfWidth * 0.8, ground - height * 0.1);
  ctx.closePath();
  ctx.fill();
}
