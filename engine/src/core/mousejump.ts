// While the page holds the pointer, a browser now and then reports one movement of hundreds of pixels that the hand
// never made, and the view leaps. A real flick is as big, but it grows over several events and goes on. So a movement
// that stands out from the ones before it is held back until the next event: that one goes the same way after a real
// flick, and is small again after a leap, which is dropped.
export interface MouseMove {
  x: number;
  y: number;
}
export type MouseFilter = (x: number, y: number, now: number) => MouseMove;

const BIG = 160; // px in one event; smaller ones always pass
const TIMES = 5; // this many times the pace so far stands out
const GOES_ON = 0.3; // the next movement is at least this share of a real flick's
const PAUSE = 120; // ms without a movement: the pace starts from nothing again

export function createMouseFilter(): MouseFilter {
  let pace = 0; // px an event, over the last few
  let last = -Infinity; // ms
  let held: MouseMove | null = null;
  return (x, y, now) => {
    const size = Math.hypot(x, y);
    if (now - last > PAUSE) {
      pace = 0;
      held = null;
    }
    last = now;
    if (held) {
      const { x: hx, y: hy } = held;
      const heldSize = Math.hypot(hx, hy);
      held = null;
      const along = (x * hx + y * hy) / heldSize;
      if (along >= heldSize * GOES_ON) {
        pace = size;
        return { x: x + hx, y: y + hy };
      }
    }
    if (size > BIG && size > pace * TIMES) {
      held = { x, y };
      return { x: 0, y: 0 };
    }
    pace = pace * 0.6 + size * 0.4;
    return { x, y };
  };
}
