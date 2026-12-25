// The player's hands: the mouse and the keys, turned into what the rules ask for. The rest of the app knows only
// `Hands`, so another source (a touch layer) can take the place of the keys. The canvas holds the mouse in a dive.
import { clamp } from '@engine/core/index.ts';
import { AMMO, type AmmoId } from '../data/ids.ts';
import { MOVE } from '../data/tune.ts';
import type { Controls } from '../logic/types.ts';

const LOOK = 0.0021; // rad for each pixel the mouse moves
const LOOK_AIM = 0.55; // slower over the sights
const KEY_YAW = 1.9; // rad/s with the arrow keys
const KEY_PITCH = 0.9;
const JUMP_PX = 400; // a mouse event longer than this is a slip of the browser, not a hand
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;

export type Hands = Omit<Controls, 'yaw' | 'pitch'>;
export interface Look {
  yaw: number;
  pitch: number;
}
export interface InputHooks {
  look: () => Look; // where the player looks; the fields are changed here
  live: () => boolean; // the hands move the player now
  aiming: () => boolean;
  sens: () => number;
  pause: () => void; // P, or Escape while the mouse is free
  book: () => void; // Tab
  lost: () => void; // the mouse was let go by the browser, or the page was left
}
export interface Input {
  read: () => Hands;
  used: () => void; // the rules have seen the presses
  fresh: () => void; // a new dive begins: nothing is held, and the player stands
  tick: (dt: number) => void;
  grab: () => void;
  letGo: () => void;
}
type Press = 'reload' | 'light' | 'bell' | 'heal';
const PRESSES: Partial<Record<string, Press>> = { KeyR: 'reload', KeyF: 'light', KeyG: 'bell', KeyH: 'heal' };
const CROUCH = ['KeyC', 'ControlLeft', 'ControlRight'];

export function createInput(canvas: HTMLCanvasElement, hooks: InputHooks): Input {
  const keys = new Set<string>();
  const pressed = new Set<Press>();
  const mouse = { fire: false, aim: false };
  let ammo: AmmoId | null = null;
  let crouch = false; // toggled: a held Ctrl with W would close the tab
  let wanted = false; // the game holds the mouse on purpose
  const axis = (plus: string, minus: string): number => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);
  function release(): void {
    keys.clear();
    pressed.clear();
    ammo = null;
    mouse.fire = false;
    mouse.aim = false;
  }
  function turn(yaw: number, pitch: number): void {
    const look = hooks.look();
    look.yaw += yaw;
    look.pitch = clamp(look.pitch + pitch, -MOVE.pitchMax, MOVE.pitchMax);
  }
  const pace = (): number => hooks.sens() * (hooks.aiming() ? LOOK_AIM : 1);
  addEventListener('mousemove', e => {
    if (!document.pointerLockElement || !hooks.live()) return;
    if (Math.abs(e.movementX) > JUMP_PX || Math.abs(e.movementY) > JUMP_PX) return;
    const k = LOOK * pace();
    turn(-e.movementX * k, -e.movementY * k);
  });
  addEventListener('mousedown', e => {
    if (!hooks.live()) return;
    if (!document.pointerLockElement) return grab(); // the first click only takes the mouse
    if (e.button === LEFT_BUTTON) mouse.fire = true;
    if (e.button === RIGHT_BUTTON) mouse.aim = true;
  });
  addEventListener('mouseup', e => {
    if (e.button === LEFT_BUTTON) mouse.fire = false;
    if (e.button === RIGHT_BUTTON) mouse.aim = false;
  });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.code === 'Tab' && !e.altKey) {
      if (!e.repeat) hooks.book();
      e.preventDefault();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) return hooks.pause();
    keys.add(e.code);
    if (!hooks.live() || e.repeat || e.metaKey) return;
    if (e.code.startsWith('Arrow') || e.ctrlKey) e.preventDefault();
    if (CROUCH.includes(e.code)) crouch = !crouch;
    if (e.code.startsWith('Shift')) crouch = false; // running stands up
    const press = PRESSES[e.code];
    if (press) pressed.add(press);
    const kind = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (kind) ammo = AMMO[Number(kind[1]) - 1];
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => {
    release();
    hooks.lost();
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement || !wanted) return;
    wanted = false;
    release();
    hooks.lost();
  });
  function grab(): void {
    wanted = true;
    // newer browsers return a promise here, which the types of this TypeScript do not know. A refusal (right after
    // Escape) is no harm: the next click asks again
    const asked = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    asked?.catch(() => {
      wanted = false;
    });
  }
  return {
    read: () => ({
      mx: axis('KeyD', 'KeyA'),
      mz: axis('KeyW', 'KeyS'),
      fire: mouse.fire,
      aim: mouse.aim,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      crouch,
      use: keys.has('KeyE'),
      reload: pressed.has('reload'),
      ammo,
      light: pressed.has('light'),
      bell: pressed.has('bell'),
      heal: pressed.has('heal'),
    }),
    used() {
      pressed.clear();
      ammo = null;
    },
    fresh() {
      release();
      crouch = false;
    },
    tick(dt) {
      const k = pace() * dt;
      const yaw = axis('ArrowLeft', 'ArrowRight');
      const pitch = axis('ArrowUp', 'ArrowDown');
      if (yaw || pitch) turn(yaw * KEY_YAW * k, pitch * KEY_PITCH * k);
    },
    grab,
    letGo() {
      wanted = false;
      mouse.fire = false;
      mouse.aim = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
  };
}
