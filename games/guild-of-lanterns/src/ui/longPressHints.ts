// The explanations a part keeps in its title. A finger resting on such a part shows the line in a small bubble, because a
// phone held upright has no hover; a mouse keeps the browser's own title. Everything here is provisional (仮).
import { isPortraitView } from './layout.ts';

// How long a finger rests on a part before its bubble opens. Everything here is provisional (仮).
export const HOLD_HINT_MS = 500;

// How far a finger may slide before the press is taken as a scroll instead. Everything here is provisional (仮).
const HOLD_HINT_SLOP = 8;

// The free space between a part and its bubble, and the least margin from the screen's edge. Provisional (仮).
const HOLD_HINT_GAP = 6;

interface Held {
  node: HTMLElement;
  title: string;
  x: number;
  y: number;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let held: Held | null = null;
let bubble: HTMLElement | null = null;

// Watch every part with a title, current and future: the page builds its cards again as the guild changes.
export function installLongPressHints(): void {
  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', clearHint, { passive: true });
  window.addEventListener('pointercancel', clearHint, { passive: true });
  window.addEventListener('blur', clearHint);
  window.addEventListener('resize', clearHint);
}

function onPointerDown(event: PointerEvent): void {
  // A mouse or a pen keeps the browser's own title, as on the wide screen.
  if (event.pointerType !== 'touch' || !isPortraitView(window.innerWidth, window.innerHeight)) return;
  clearHint();
  const node = (event.target as Element | null)?.closest<HTMLElement>('[title]');
  if (!node) return;
  const title = node.getAttribute('title')?.trim() ?? '';
  if (!title) return;
  held = { node, title, x: event.clientX, y: event.clientY };
  timer = setTimeout(openHint, HOLD_HINT_MS);
}

function onPointerMove(event: PointerEvent): void {
  if (!held) return;
  if (Math.hypot(event.clientX - held.x, event.clientY - held.y) > HOLD_HINT_SLOP) clearHint();
}

function openHint(): void {
  timer = null;
  if (!held) return;
  const { node, title } = held;
  // The browser's own title would cover the bubble on some phones, so the bubble holds the line while it is open.
  node.removeAttribute('title');
  bubble = document.createElement('div');
  bubble.className = 'hold-hint';
  bubble.setAttribute('role', 'status');
  bubble.textContent = title;
  document.body.append(bubble);
  placeBubble(node, bubble);
}

function placeBubble(node: HTMLElement, hint: HTMLElement): void {
  const rect = node.getBoundingClientRect();
  const width = hint.offsetWidth;
  const height = hint.offsetHeight;
  const left = Math.min(
    Math.max(HOLD_HINT_GAP, rect.left + rect.width / 2 - width / 2),
    window.innerWidth - width - HOLD_HINT_GAP,
  );
  const above = rect.top - height - HOLD_HINT_GAP;
  const top = above >= HOLD_HINT_GAP ? above : rect.bottom + HOLD_HINT_GAP;
  hint.style.left = `${left}px`;
  hint.style.top = `${top}px`;
}

// Let the finger go, slide it, or touch another part: the bubble closes and the title goes back.
function clearHint(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (held) {
    if (!held.node.getAttribute('title')) held.node.setAttribute('title', held.title);
    held = null;
  }
  bubble?.remove();
  bubble = null;
}
