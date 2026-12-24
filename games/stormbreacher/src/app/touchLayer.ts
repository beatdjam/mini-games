// The touch controls on the page (#touch): passes the pointers on to touchPad.ts and draws the stick and the buttons.
// The engine's touch input (engine/src/ui/input.ts) brings the engine's renderer and canvas along, which this game does
// not use, and its buttons are those of a shooter; the feel (stick size, look speed) is the same.
import { el } from '@engine/core/index.ts';
import { createTouchPad, TOUCH_BUTTONS, type TouchButton, type TouchPad } from './touchPad.ts';

export interface TouchHooks {
  look: (yaw: number, pitch: number) => void;
  press: () => void; // a finger went down on the picture
  pause: () => void; // the pause button
  away: () => void; // the page was hidden, or the phone was turned upright
  tapped: () => void; // a finger was lifted: what a browser takes as leave to play sound
}
export type Touch = Pick<TouchPad, 'read' | 'dashDone' | 'tick' | 'release'>;

const isButton = (name: string | undefined): name is TouchButton => TOUCH_BUTTONS.some(b => b === name);

// (only where the browser can: an iPhone has no full screen for a page)
function wireFullscreen(): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.full')];
  const refresh = (): void => {
    for (const b of buttons) b.hidden = !document.fullscreenEnabled || !!document.fullscreenElement;
  };
  async function enter(): Promise<void> {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // the types of this TypeScript do not know lock; browsers without it are left as they are
    const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
    await orientation.lock?.('landscape');
  }
  for (const b of buttons) b.addEventListener('click', () => void enter().catch(refresh));
  document.addEventListener('fullscreenchange', refresh);
  refresh();
}
export function createTouch(hooks: TouchHooks): Touch {
  const layer = el('#touch');
  const base = el('#stick');
  const knob = el('#stick i');
  const pad = createTouchPad({ width: () => innerWidth, look: hooks.look });

  function draw(): void {
    const s = pad.stick();
    base.classList.toggle('on', !!s);
    if (s) {
      base.style.left = `${s.x}px`;
      base.style.top = `${s.y}px`;
      knob.style.transform = `translate(${s.knobX}px, ${s.knobY}px)`;
    }
    for (const b of TOUCH_BUTTONS) el(`[data-tap="${b}"]`).classList.toggle('down', pad.held(b));
  }
  function release(): void {
    pad.release();
    draw();
  }
  layer.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const name = (e.target as Element).closest<HTMLElement>('[data-tap]')?.dataset.tap;
    if (name === 'pause') {
      hooks.pause();
      return;
    }
    pad.down(e.pointerId, e.clientX, e.clientY, isButton(name) ? name : null);
    hooks.press();
    draw();
  });
  // on the window: a finger is followed to its end wherever it goes
  addEventListener('pointermove', e => {
    pad.move(e.pointerId, e.clientX, e.clientY);
    if (pad.stick()) draw();
  });
  const up = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    pad.up(e.pointerId);
    draw();
    if (e.type === 'pointerup') hooks.tapped();
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  // no magnifier, no scrolling, no click made out of the touch
  layer.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault()); // the pinch of iOS
  // nobody tells the page about fingers that were lifted while it was away
  function leave(): void {
    release();
    hooks.away();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
  });
  matchMedia('(orientation: portrait)').addEventListener('change', e => {
    if (e.matches) leave();
  });
  wireFullscreen();
  return { read: pad.read, dashDone: pad.dashDone, tick: pad.tick, release };
}
