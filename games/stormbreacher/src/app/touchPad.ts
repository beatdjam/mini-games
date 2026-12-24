// Fingers on the screen, turned into the controls. No page here: touchLayer.ts feeds it the pointers.
// The left half is a stick that appears under the finger, the right half turns the view, and a finger that holds the
// shield button turns it too: aiming while the shield is up is the heart of this game.
import type { Controls } from '../logic/types.ts';

export const STICK_R = 55; // how far the knob goes (px)
const STICK_DEAD = 6; // px
const LOOK = 0.0055; // rad for each px a finger is dragged
const PITCH_PART = 0.6; // up and down turns less: a thumb moves in an arc
// The shield button is near the right edge, which leaves little room to drag that way. A finger pushed against the
// edge keeps turning.
const EDGE = 28; // px
const EDGE_TRAVEL = 16; // only a finger that was dragged there, not one that landed there (px)
const EDGE_YAW = 1.8; // rad/s
const CHARGE_HOLD = 0.25; // a tap raises the shield for at least this long, enough for the rules to let it go (s)

export const TOUCH_BUTTONS = ['shield', 'charge', 'dash'] as const;
export type TouchButton = (typeof TOUCH_BUTTONS)[number];
interface Finger {
  role: 'stick' | 'look' | TouchButton;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
}
export interface TouchPadHooks {
  width: () => number; // of the screen (px)
  look: (yaw: number, pitch: number) => void; // rad, before the player's look speed
}
export interface TouchPad {
  down: (id: number, x: number, y: number, button: TouchButton | null) => void;
  move: (id: number, x: number, y: number) => void;
  up: (id: number) => void;
  release: () => void; // forgets every finger
  tick: (dt: number) => void;
  read: () => Omit<Controls, 'yaw' | 'aim'>;
  dashDone: () => void;
  held: (button: TouchButton) => boolean;
  stick: () => { x: number; y: number; knobX: number; knobY: number } | null; // where to draw it (px)
}
export function createTouchPad(hooks: TouchPadHooks): TouchPad {
  const fingers = new Map<number, Finger>();
  let chargeLeft = 0; // s
  let dash = false;
  const find = (role: Finger['role']): Finger | undefined => [...fingers.values()].find(f => f.role === role);
  const turns = (f: Finger): boolean => f.role === 'look' || f.role === 'shield';

  function stick(): ReturnType<TouchPad['stick']> {
    const f = find('stick');
    if (!f) return null;
    const dx = f.x - f.fromX;
    const dy = f.y - f.fromY;
    const l = Math.hypot(dx, dy);
    const k = l < STICK_DEAD ? 0 : Math.min(1, STICK_R / l);
    return { x: f.fromX, y: f.fromY, knobX: dx * k, knobY: dy * k };
  }
  return {
    down(id, x, y, button) {
      const role = button ?? (x < hooks.width() / 2 ? 'stick' : 'look');
      // the newest finger takes the part over, so one whose end the browser never told cannot block it
      for (const [other, f] of fingers) if (f.role === role) fingers.delete(other);
      fingers.set(id, { role, fromX: x, fromY: y, x, y });
      if (role === 'charge') chargeLeft = CHARGE_HOLD;
      if (role === 'dash') dash = true;
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      if (turns(f)) hooks.look(-(x - f.x) * LOOK, -(y - f.y) * LOOK * PITCH_PART);
      f.x = x;
      f.y = y;
    },
    up: id => void fingers.delete(id),
    release() {
      fingers.clear();
      chargeLeft = 0;
      dash = false;
    },
    tick(dt) {
      chargeLeft = Math.max(0, chargeLeft - dt);
      const pushing = [...fingers.values()].some(
        f => turns(f) && f.x > hooks.width() - EDGE && f.x - f.fromX > EDGE_TRAVEL,
      );
      if (pushing) hooks.look(-EDGE_YAW * dt, 0);
    },
    read() {
      const s = stick();
      // The charge button raises the shield by itself: one thumb can let the shield go and then charge.
      const fire = !!find('charge') || chargeLeft > 0;
      return {
        mx: s ? s.knobX / STICK_R : 0,
        mz: s ? (0 - s.knobY) / STICK_R : 0,
        fire,
        guard: fire || !!find('shield'),
        dash,
      };
    },
    dashDone() {
      dash = false;
    },
    held: button => !!find(button),
    stick,
  };
}
