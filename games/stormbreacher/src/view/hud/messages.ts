// Words that come and go: the radio, the big banner, and the small ones that float up.
import { el, t } from '@engine/core/index.ts';
import type { RadioLine } from '../../logic/types.ts';

const QUEUE_MAX = 2; // lines waiting; older ones are dropped, they are about a moment that passed
const POP_MS = 1500;
const POP_GAP_MS = 500; // pops nearer to each other than this stand in rows
const POP_ROW_REM = 2.4;

export type PopTone = 'bad' | 'good' | 'press';
export interface Messages {
  radio: (line: RadioLine) => void;
  big: (text: string, sub?: string) => void;
  pop: (text: string, tone: PopTone) => void;
  tick: (dt: number, onRadio: () => void) => void;
  clear: () => void;
}
export function createMessages(): Messages {
  const radio = el('#radio');
  const big = el('#big');
  const pops = el('#pops');
  const queue: RadioLine[] = [];
  let left = 0; // seconds of the line that is being said
  let row = 0;
  let lastPop = 0;
  return {
    radio(line) {
      if (line.now) {
        queue.length = 0;
        left = 0;
      }
      queue.push(line);
      if (queue.length > QUEUE_MAX) queue.shift();
    },
    big(text, sub = '') {
      el('#big span').textContent = text;
      el('#big small').textContent = sub;
      big.classList.remove('on');
      void big.offsetWidth; // starts the animation over
      big.classList.add('on');
    },
    pop(text, tone) {
      const now = performance.now();
      row = now - lastPop < POP_GAP_MS ? row + 1 : 0;
      lastPop = now;
      const e = document.createElement('i');
      e.textContent = text;
      e.className = tone;
      e.style.top = `${row * POP_ROW_REM}rem`;
      pops.append(e);
      setTimeout(() => e.remove(), POP_MS);
    },
    tick(dt, onRadio) {
      left -= dt;
      if (left > 0) return;
      const line = queue.shift();
      radio.classList.toggle('on', !!line);
      if (!line) return;
      left = line.sec;
      el('#radio b').textContent = line.name ? t(`name.${line.name}`) : t(`who.${line.who}`);
      el('#radio p').textContent = t(`radio.${line.key}`);
      onRadio();
    },
    clear() {
      queue.length = 0;
      left = 0;
      pops.replaceChildren();
      big.classList.remove('on');
    },
  };
}
