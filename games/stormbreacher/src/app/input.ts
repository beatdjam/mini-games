// Mouse and keys. The mouse is held by the canvas in a sortie; everything can also be done from a trackpad and keys.
import { clamp } from '../logic/math.ts';
import type { Controls } from '../logic/types.ts';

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
  press: () => void; // a mouse button went down
  pause: () => void; // P or Escape
  lost: (failed: boolean) => void; // the mouse was let go by the browser, or could not be taken
}
export interface Input {
  read: () => Omit<Controls, 'yaw' | 'aim'>;
  dashDone: () => void;
  turnByKeys: (dt: number) => void;
  grab: () => void;
  letGo: () => void;
}
export function createInput(canvas: HTMLCanvasElement, hooks: InputHooks): Input {
  const keys = new Set<string>();
  const mouse = { fire: false, guard: false };
  let dash = false;
  let wanted = false; // the game holds the mouse on purpose
  const down = (...codes: string[]): boolean => codes.some(c => keys.has(c));
  const release = (): void => {
    keys.clear();
    mouse.fire = false;
    mouse.guard = false;
  };
  function turn(yaw: number, pitch: number): void {
    const look = hooks.look();
    look.yaw += yaw;
    look.pitch = clamp(look.pitch + pitch, PITCH_MIN, PITCH_MAX);
  }
  addEventListener('mousemove', e => {
    if (!document.pointerLockElement || !hooks.turning()) return;
    const k = LOOK * hooks.sens() * (hooks.guarding() ? LOOK_GUARD : 1);
    turn(-e.movementX * k, -e.movementY * k);
  });
  addEventListener('mousedown', e => {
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
    read: () => ({
      mx: (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0),
      mz: (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0),
      fire: mouse.fire || down('KeyE'),
      guard: mouse.guard || down('ShiftLeft', 'ShiftRight'),
      dash,
    }),
    dashDone() {
      dash = false;
    },
    turnByKeys(dt) {
      const k = hooks.sens() * dt;
      const yaw = (down('ArrowLeft') ? 1 : 0) - (down('ArrowRight') ? 1 : 0);
      const pitch = (down('ArrowUp') ? 1 : 0) - (down('ArrowDown') ? 1 : 0);
      if (yaw || pitch) turn(yaw * KEY_YAW * k, pitch * KEY_PITCH * k);
    },
    grab() {
      wanted = true;
      // newer browsers return a promise here, which the types of this TypeScript do not know
      const asked = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      asked?.catch(failed);
    },
    letGo() {
      wanted = false;
      release();
      if (document.pointerLockElement) document.exitPointerLock();
    },
  };
}
