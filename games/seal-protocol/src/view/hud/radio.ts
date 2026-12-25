// The radio: a talk is said line by line, each as long as it takes to read. One talk waits at most; a call cuts in.
import { el, lang, t } from '@engine/core/index.ts';
import { words, type TalkLine } from '../../i18n/words.ts';

const BASE_SEC = 1.5; // a line stays this long...
const LETTER_SEC: Record<string, number> = { ja: 0.11, en: 0.052 }; // ...and this much more for each letter
const GAP_SEC = 0.35; // between two lines

export interface Radio {
  // `now`: about this very moment, so it drops what is being said
  say: (key: string, values?: Record<string, string>, now?: boolean) => void;
  tick: (dt: number) => void;
  quietFor: () => number; // s since the last word
  clear: () => void;
}
export function createRadio(spoke: () => void): Radio {
  const box = el('#radio');
  let lines: TalkLine[] = [];
  let left = 0;
  let quiet = 0;
  const fill = (text: string, values: Record<string, string>): string =>
    text.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '');
  function next(): void {
    const line = lines.shift();
    box.classList.toggle('on', !!line);
    if (!line) return;
    spoke();
    const [who, text] = line;
    el('#radio b').textContent = t(`who.${who}`);
    el('#radio p').textContent = text;
    box.dataset.who = who;
    left = BASE_SEC + text.length * (LETTER_SEC[lang] ?? LETTER_SEC.en) + GAP_SEC;
  }
  return {
    say(key, values = {}, now = false) {
      const talk = (words().talk[key] ?? []).map(([who, text]): TalkLine => [who, fill(text, values)]);
      if (!now && lines.length) return;
      if (now) {
        lines = talk;
        left = 0;
      } else lines.push(...talk);
      quiet = 0;
    },
    tick(dt) {
      if (left <= 0 && !lines.length) quiet += dt;
      if (left <= 0 && !lines.length) return;
      left -= dt;
      if (left <= 0) next();
    },
    quietFor: () => quiet,
    clear() {
      lines = [];
      left = 0;
      quiet = 0;
      box.classList.remove('on');
    },
  };
}
