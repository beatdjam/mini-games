// Mouse, keys and touch. The mouse is held by the canvas in a sortie; everything can also be done from a trackpad and
// keys, or with the fingers (touchLayer.ts). body.touch says which of the two the player uses now.
import { createMouseFilter } from '@engine/core/index.ts';
import { clamp } from '../logic/math.ts';
import type { Controls } from '../logic/types.ts';
import { createTouch } from './touchLayer.ts';

const LOOK = 0.0021; // rad for each pixel the mouse moves
const LOOK_GUARD = 0.8; // slower behind the shield
const KEY_YAW = 1.9; // rad/s with the arrow keys
const KEY_PITCH = 0.7;
const PITCH_MIN = -0.42;
const PITCH_MAX = 0.34;
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;

export interface InputHooks {
  look: () => { yaw: number; pitch: number }; // where the player looks; the fields are changed here
  turning: () => boolean; // the mouse turns the view now
  guarding: () => boolean;
  sens: () => number;
  press: () => void; // a mouse button or a finger went down
  pause: () => void; // P, Escape or the pause button
  tapped: () => void; // a finger was lifted
  lost: (failed: boolean) => void; // the mouse was let go by the browser, or could not be taken; or the page was left
}
export interface Input {
  read: () => Omit<Controls, 'yaw' | 'aim'>;
  dashDone: () => void;
  turnByKeys: (dt: number) => void; // every frame of play; also a finger held against the edge
  grab: () => void;
  letGo: () => void;
}
export function createInput(canvas: HTMLCanvasElement, hooks: InputHooks): Input {
  const keys = new Set<string>();
  const mouse = { fire: false, guard: false };
  const realMove = createMouseFilter();
  let dash = false;
  let wanted = false; // the game holds the mouse on purpose
  let fingers = false; // the player plays by touch
  const down = (...codes: string[]): boolean => codes.some(c => keys.has(c));
  const release = (): void => {
    keys.clear();
    mouse.fire = false;
    mouse.guard = false;
    touch.release();
  };
  const pace = (): number => hooks.sens() * (hooks.guarding() ? LOOK_GUARD : 1);
  const touch = createTouch({
    look(yaw, pitch) {
      if (hooks.turning()) turn(yaw * pace(), pitch * pace());
    },
    press: () => hooks.press(),
    pause: () => hooks.pause(),
    tapped: () => hooks.tapped(),
    away() {
      if (fingers) hooks.lost(false);
    },
  });
  function use(byTouch: boolean): void {
    if (fingers === byTouch) return;
    fingers = byTouch;
    document.body.classList.toggle('touch', byTouch);
    letGo();
  }
  function letGo(): void {
    wanted = false;
    release();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  use(matchMedia('(pointer: coarse)').matches);
  // (first of all listeners, so the rest already know. The mouse events a browser makes out of a touch come without a
  // pointerdown of a mouse, so they do not switch back)
  addEventListener('pointerdown', e => use(e.pointerType !== 'mouse'), true);
  function turn(yaw: number, pitch: number): void {
    const look = hooks.look();
    look.yaw += yaw;
    look.pitch = clamp(look.pitch + pitch, PITCH_MIN, PITCH_MAX);
  }
  addEventListener('mousemove', e => {
    if (!document.pointerLockElement) return;
    const move = realMove(e.movementX, e.movementY, e.timeStamp);
    if (!hooks.turning()) return;
    const k = LOOK * pace();
    turn(-move.x * k, -move.y * k);
  });
  addEventListener('mousedown', e => {
    if (fingers) return;
    if (e.button === LEFT_BUTTON) mouse.fire = true;
    if (e.button === RIGHT_BUTTON) mouse.guard = true;
    hooks.press();
  });
  addEventListener('mouseup', e => {
    if (e.button === LEFT_BUTTON) mouse.fire = false;
    if (e.button === RIGHT_BUTTON) mouse.guard = false;
  });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    use(false);
    if (e.code === 'Space' && !e.repeat) dash = true;
    keys.add(e.code);
    if (hooks.turning() && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) hooks.pause();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => {
    release();
    hooks.lost(false);
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement || !wanted) return;
    wanted = false;
    hooks.lost(false);
  });
  const failed = (): void => {
    wanted = false;
    // (a browser may refuse right after Escape; a moment later the lock may still have come)
    setTimeout(() => {
      if (!document.pointerLockElement) hooks.lost(true);
    }, 60);
  };
  document.addEventListener('pointerlockerror', failed);
  return {
    read: () =>
      fingers
        ? touch.read()
        : {
            mx: (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0),
            mz: (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0),
            fire: mouse.fire || down('KeyE'),
            guard: mouse.guard || down('ShiftLeft', 'ShiftRight'),
            dash,
          },
    dashDone() {
      dash = false;
      touch.dashDone();
    },
    turnByKeys(dt) {
      touch.tick(dt);
      const k = hooks.sens() * dt;
      const yaw = (down('ArrowLeft') ? 1 : 0) - (down('ArrowRight') ? 1 : 0);
      const pitch = (down('ArrowUp') ? 1 : 0) - (down('ArrowDown') ? 1 : 0);
      if (yaw || pitch) turn(yaw * KEY_YAW * k, pitch * KEY_PITCH * k);
    },
    grab() {
      if (fingers) return;
      wanted = true;
      // newer browsers return a promise here, which the types of this TypeScript do not know
      const asked = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      asked?.catch(failed);
    },
    letGo,
  };
}
