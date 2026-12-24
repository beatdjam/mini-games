// What the player sees of themselves: the camera at the eye and the gun in hand.
import { rand } from '@engine/core/index.ts';
import { camera, gun } from '@engine/render/index.ts';
import { EYE } from '../data/level.ts';
import { screenFx } from '../ui/hud.ts';
import { player } from './player.ts';
import { GUNFX, curVM } from './viewmodel.ts';

// ---- tuning numbers used only here ----
const SHAKE_DECAY = 1.2; // screen shake fades by this per second
const GUN_KICK_DECAY = 0.7; // gun recoil fades by this per second

// the camera at the player's eye with head bob, moved by (sx, sy, sz) of shake
function aimCamera(sx = 0, sy = 0, sz = 0) {
  camera.position.set(player.x + sx, player.fy + EYE + Math.sin(player.bob) * 0.05 + sy, player.z + sz);
  camera.rotation.set(player.pitch, player.yaw, 0);
}
// camera: head bob and screen shake (shake draws 3 random numbers per frame, in x, y, z order)
export function updateCamera(dt: number) {
  screenFx.shake = Math.max(0, screenFx.shake - dt * SHAKE_DECAY);
  const shakeRange = screenFx.shake * screenFx.shake;
  aimCamera(rand(-shakeRange, shakeRange), rand(-shakeRange, shakeRange), rand(-shakeRange, shakeRange));
}
// the camera and the gun in hand put on the player at once, for a stage just set up: the play systems that move them
// do not run while the start chips are picked (state 'perk'), and the camera was still where the base's backdrop left it
export function placeView() {
  aimCamera();
  updateGunView(0);
}

// 0 -> 1 -> 0 over a reload (how far the gun is lowered and tilted); 0 when not reloading
function reloadPhase(): number {
  if (player.reloadT <= 0) return 0;
  const progress = 1 - player.reloadT / player.reloadMax;
  return Math.sin(Math.PI * progress);
}

// the gun in hand: bob, recoil, reload dip and muzzle flash
export function updateGunView(dt: number) {
  GUNFX.gunKick = Math.max(0, GUNFX.gunKick - dt * GUN_KICK_DECAY);
  const viewModel = curVM!,
    restPos = viewModel.userData.pos;
  const reload = reloadPhase();
  gun.position.set(
    restPos[0] + Math.cos(player.bob * 0.5) * 0.012,
    restPos[1] + Math.abs(Math.sin(player.bob * 0.5)) * 0.012 - GUNFX.gunKick * 0.3 - reload * 0.18,
    restPos[2] + GUNFX.gunKick,
  );
  gun.rotation.set(GUNFX.gunKick * 1.6 - reload * 0.7, 0, reload * 0.5);
  GUNFX.flashT -= dt;
  viewModel.userData.flash.visible = GUNFX.flashT > 0;
}
