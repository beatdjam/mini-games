// A battlefield picture that is still loading leaves the stage's dark ground alone; the code-drawn background appears
// only when the picture cannot be read.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import type { BattleBackdropId } from '../../src/data/view.ts';
import { backdropCodeDrawCount, backdropReady, backdropSourceUrl, buildBackground } from '../../src/ui/field.ts';
import { bootPage, change, openTrial, setSeed } from './helpers.ts';

const BACKDROP_IDS: readonly BattleBackdropId[] = ['yard', 'forest', 'highland', 'crypt', 'storm', 'cave'];
const HELD_FILES = ['bg-highland.png', 'bg-crypt.png'] as const;
type HeldMode = 'load' | 'fail';

interface HeldImage {
  release(mode: HeldMode): void;
}

const held = new Map<string, HeldImage>();
const requested = new Set<string>();

// Hold two of the pictures before the page loads, so a test decides when they arrive or fail. The page's image loader
// only uses `new Image()`, so wrapping it for this page is enough.
function installControlledImages(): void {
  const NativeImage = window.Image;
  const srcDescriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (!srcDescriptor?.set) throw new Error('img src');
  const srcSet = srcDescriptor.set;
  const ControlledImage = function (width?: number, height?: number): HTMLImageElement {
    const image = width === undefined ? new NativeImage() : new NativeImage(width, height);
    const nativeDecode = image.decode.bind(image);
    let actual = '';
    let heldFile: string | null = null;
    let decodePromise: Promise<void> | null = null;
    let resolveDecode: (() => void) | null = null;
    let rejectDecode: ((error: unknown) => void) | null = null;

    Object.defineProperty(image, 'src', {
      configurable: true,
      get: () => actual,
      set: (value: string) => {
        actual = value;
        requested.add(value);
        const match = HELD_FILES.find(file => value.includes(file));
        if (match) {
          heldFile = match;
          held.set(match, {
            release(mode) {
              const target = mode === 'load' ? value : 'data:image/png;base64,AAAA';
              actual = target;
              srcSet.call(image, target);
              nativeDecode().then(
                () => resolveDecode?.(),
                error => rejectDecode?.(error),
              );
            },
          });
          return;
        }
        srcSet.call(image, value);
      },
    });

    image.decode = (): Promise<void> => {
      if (!heldFile) return nativeDecode();
      if (!decodePromise) {
        decodePromise = new Promise<void>((resolve, reject) => {
          resolveDecode = resolve;
          rejectDecode = reject;
        });
      }
      return decodePromise;
    };
    return image;
  };
  window.Image = ControlledImage as unknown as typeof Image;
}

beforeAll(async () => {
  installControlledImages();
  await bootPage(freshGuild());
});

test('all six battlefield pictures are requested when the page opens', () => {
  for (const id of BACKDROP_IDS) expect(requested.has(backdropSourceUrl(id)), id).toBe(true);
});

test('a loading backdrop leaves the dark ground alone until its picture is decoded', async () => {
  const before = backdropCodeDrawCount();
  openTrial();
  change('#glEncounter', 'sky');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  expect(stage.dataset.backdrop).toBe('highland');
  expect(backdropReady('highland')).toBe(false);
  await new Promise(resolve => setTimeout(resolve, 100));
  expect(backdropCodeDrawCount()).toBe(before);

  // While loading the background canvas stays clear, so the stage's own dark ground shows through.
  const waiting = buildBackground('highland', 32, 32, 1).getContext('2d')!.getImageData(1, 1, 1, 1).data;
  expect(waiting[3]).toBe(0);
  const ctx = stage.getContext('2d')!;
  const cornerAlpha = (): number => ctx.getImageData(1, 1, 1, 1).data[3] ?? 0;
  expect(cornerAlpha()).toBe(0);

  held.get('bg-highland.png')!.release('load');
  await expect.poll(() => backdropReady('highland'), { timeout: 15000 }).toBe(true);
  await expect.poll(cornerAlpha, { timeout: 15000 }).toBeGreaterThan(0);
  expect(backdropCodeDrawCount()).toBe(before);
});

test('a picture that fails to load falls back to the code-drawn background', async () => {
  const before = backdropCodeDrawCount();
  openTrial();
  change('#glEncounter', 'crypt');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  expect(stage.dataset.backdrop).toBe('crypt');
  expect(backdropReady('crypt')).toBe(false);
  await new Promise(resolve => setTimeout(resolve, 100));
  expect(backdropCodeDrawCount()).toBe(before);

  held.get('bg-crypt.png')!.release('fail');
  await expect.poll(() => backdropCodeDrawCount(), { timeout: 15000 }).toBeGreaterThan(before);
  const ctx = stage.getContext('2d')!;
  await expect.poll(() => ctx.getImageData(1, 1, 1, 1).data[3] ?? 0, { timeout: 15000 }).toBeGreaterThan(0);
});
