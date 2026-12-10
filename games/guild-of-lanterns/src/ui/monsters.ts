// The enemies on the battle stage are pixel-art pictures, one per kind, loaded once and drawn without smoothing; a new
// kind must add an entry here (the sources table is a Record, so a missing kind is a type error). Everything here is
// provisional (仮).
import type { EnemyKind } from '../data/types.ts';
import foeBrute from '../../assets/foes/foe-brute.png';
import foeGolem from '../../assets/foes/foe-golem.png';
import foeGrunt from '../../assets/foes/foe-grunt.png';
import foeHarpy from '../../assets/foes/foe-harpy.png';
import foeRevenant from '../../assets/foes/foe-revenant.png';
import foeShaman from '../../assets/foes/foe-shaman.png';
import foeStorm from '../../assets/foes/foe-storm.png';
import foeUndead from '../../assets/foes/foe-undead.png';
import foeWolf from '../../assets/foes/foe-wolf.png';

const INK = '#120d0a';
const FOE_FLASH = '#ffffff';

const FOE_SOURCES: Record<EnemyKind, string> = {
  grunt: foeGrunt,
  wolf: foeWolf,
  harpy: foeHarpy,
  shaman: foeShaman,
  golem: foeGolem,
  brute: foeBrute,
  undead: foeUndead,
  storm: foeStorm,
  revenant: foeRevenant,
};

// One picture per kind, made the first time the stage asks for it and then reused.
const foeImages = new Map<EnemyKind, HTMLImageElement>();
const whiteFoes = new Map<EnemyKind, HTMLCanvasElement>();

// The picture's address for a plain <img>, such as the faces on a league's card.
export function foeSourceUrl(kind: EnemyKind): string {
  return FOE_SOURCES[kind];
}

export function foeImage(kind: EnemyKind): HTMLImageElement {
  let image = foeImages.get(kind);
  if (!image) {
    image = new Image();
    image.src = FOE_SOURCES[kind];
    foeImages.set(kind, image);
  }
  return image;
}

export function foeReady(kind: EnemyKind): boolean {
  const image = foeImages.get(kind);
  return !!image && image.complete && image.naturalWidth > 0;
}

// A white copy of one picture, made once per kind: a hit flashes the enemy in its own shape.
function whiteFoe(kind: EnemyKind, image: HTMLImageElement): HTMLCanvasElement | null {
  const cached = whiteFoes.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = FOE_FLASH;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  whiteFoes.set(kind, canvas);
  return canvas;
}

// Draw the picture standing on the origin, `h` high and as wide as it is tall.
export function drawMonster(ctx: CanvasRenderingContext2D, kind: EnemyKind, h: number, flash = false): void {
  const image = foeImages.get(kind);
  if (!image || !image.complete || image.naturalWidth <= 0) return;
  const source = flash ? whiteFoe(kind, image) : image;
  if (!source) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, -h / 2, -h, h, h);
  ctx.restore();
}

// How large each kind is drawn compared with the row's base height. Everything here is provisional (仮).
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
