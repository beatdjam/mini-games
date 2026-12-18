import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { PIXEL_FX_VIEW } from '../../src/data/view.ts';
import { castingGuild } from '../fixtures.ts';
import { bootPage, canvasHasColor, change, openTrial, select, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(castingGuild());
});

test('the battle draws its effects and damage numbers on the low-resolution pixel layer', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'pack');
  change('#glLevel', '5');
  select('#glPreset').value = 'naive';
  el<HTMLButtonElement>('#glLoadPreset').click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const layer = (): HTMLCanvasElement | null => document.querySelector('.pixel-fx-canvas');
  await expect.poll(() => !!layer() && layer()!.width > 0, { timeout: 15000 }).toBe(true);
  const canvas = layer()!;
  const overlay = el<HTMLElement>('#glFightFx');
  expect(getComputedStyle(canvas).imageRendering).toBe('pixelated');
  expect(canvas.width).toBe(Math.ceil(overlay.getBoundingClientRect().width / PIXEL_FX_VIEW.lowResDivisor));
  expect(canvas.width).toBeLessThan(overlay.getBoundingClientRect().width / 2);

  // A damage number is painted as solid colour cells on the low-resolution layer, not as DOM digits.
  await expect
    .poll(
      () =>
        canvasHasColor(canvas, PIXEL_FX_VIEW.damage) ||
        canvasHasColor(canvas, PIXEL_FX_VIEW.crit) ||
        canvasHasColor(canvas, PIXEL_FX_VIEW.weak),
      { timeout: 15000, interval: 30 },
    )
    .toBe(true);
  expect(document.querySelectorAll('.float-num-value')).toHaveLength(0);
});
