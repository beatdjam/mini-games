// The class emblems are drawn once per class and kept as data URLs, so a seat or a clear-screen portrait does not
// redraw the canvas.
import { VIEW_TUNE } from '../../data/view.ts';
import { drawEmblem, emblemFor } from '../monsters.ts';

const EMBLEM_SIZE = 42;
const emblemImages = new Map<string, string>();

export function emblemImage(classKind: string): string {
  const cached = emblemImages.get(classKind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(EMBLEM_SIZE * dpr));
  canvas.height = Math.max(1, Math.round(EMBLEM_SIZE * dpr));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawEmblem(
      ctx,
      emblemFor(classKind),
      EMBLEM_SIZE / 2,
      EMBLEM_SIZE / 2,
      EMBLEM_SIZE * 0.56,
      VIEW_TUNE.memberEmblemColor,
    );
  }
  const url = canvas.toDataURL();
  emblemImages.set(classKind, url);
  return url;
}
