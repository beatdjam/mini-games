// Screenshot of the mech's blow (SB-1756): the prototype's free left arm throws it, so the blow is played, the picture
// taken on the frame it lands, and the camera put at the mech's left so the arm's swing shows. npm run shots. Not a
// test: it is not part of npm test or the CI (the drawn pixels differ between machines). SHOTS_OUT=<folder> picks where
// the picture goes; SHOTS_ONLY=<text> takes only the shots whose names contain it.
import { beforeAll, test } from 'vitest';
import { page } from 'vitest/browser';
import { systems } from '@engine/core/index.ts';
import { camera, scene } from '@engine/render/index.ts';
import { boot } from '../src/app/boot.ts';
import { lookOf } from '../src/data/looks.ts';
import { M1B_HAND } from '../src/data/maps/m1b-hand.ts';
import { meleeHitSec } from '../src/data/melee.ts';
import { MECH_TUNE } from '../src/data/tune.ts';
import { buildMapScene } from '../src/dev/views/mapView.ts';
import { applyLookTo } from '../src/view/look.ts';
import { animateProtoMech, buildProtoMech } from '../src/view/mechProtoModel.ts';
// loads the language files and boots the page, as the real page does
import '../src/main.ts';

declare const __SHOTS_OUT__: string; // the folder the pictures go to (vitest.shots.config.ts)
declare const __SHOTS_ONLY__: string; // only the shots whose names contain this ('' = all)

const DRAWN_FRAMES = 3; // frames drawn before the picture, so it does not show the one before the state was set
const HIDDEN = 'body * { visibility: hidden !important; } #gl { visibility: visible !important; }'; // only the 3D view

const wanted = (name: string) => !__SHOTS_ONLY__ || name.includes(__SHOTS_ONLY__);
const frame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));

async function picture(name: string): Promise<void> {
  for (let n = 0; n < DRAWN_FRAMES; n++) await frame();
  await page.screenshot({ path: `${__SHOTS_OUT__}/${name}.png` });
}

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
  // main.ts imports the dev views after boot; wait for that import, so a view does not open late and move the camera
  await import('../src/dev/dev.ts');
  const hide = document.createElement('style');
  hide.textContent = HIDDEN;
  document.head.appendChild(hide);
});

test('melee-view', async () => {
  if (!wanted('melee-view')) return;
  const height = MECH_TUNE.height;
  const MECH_MARGIN = 4;
  const { built } = buildMapScene(M1B_HAND);
  applyLookTo({ ...lookOf('m1'), pixel: 1 }, built.group);
  const at = {
    x: (M1B_HAND.bounds.minX + M1B_HAND.bounds.maxX) / 2,
    z: M1B_HAND.bounds.maxZ - MECH_MARGIN,
  };
  const proto = buildProtoMech(height);
  proto.position.set(at.x, 0, at.z);
  scene.add(proto);
  // The views' systems move the camera every frame, so they are stopped while the picture is taken.
  for (const system of systems) system.enabled = false;

  // Act the blow out at 1/60 s a frame, so the picture falls on the frame it lands.
  const frames = Math.ceil(meleeHitSec() * 60) + 1;
  const dt = 1 / 60;
  for (let i = 0; i < frames; i++)
    animateProtoMech(
      proto,
      { speed: 0, grounded: true, boosting: false, landSpeed: null, fired: false, meleeT: (i + 1) * dt },
      dt,
    );

  // The mech's left front: the free arm is the near one.
  camera.position.set(at.x - height, height * 0.65, at.z - height * 0.9);
  camera.lookAt(at.x, height * 0.55, at.z);
  await picture('melee-view');
});
