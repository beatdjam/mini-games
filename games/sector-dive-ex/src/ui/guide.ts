import { keyText } from './keyText.ts';
import { isTouch, el } from '@engine/core/index.ts';
import { GUIDE_TOUCH, GUIDE_DESK } from '../data/controls.ts';

// The how-to-play list: on a PC with the keys assigned now

// a PC guide text with {action} / {action.0} replaced by the keys assigned now (all of them / the first one)
const withKeys = (text: string) =>
  text.replace(/\{(\w+)(?:\.(\d))?\}/g, (_, action: string, index?: string) =>
    keyText(action, index === undefined ? undefined : Number(index)),
  );
export function renderGuide() {
  const rows = isTouch ? GUIDE_TOUCH : GUIDE_DESK.map(([a, b]): [string, string] => [a, withKeys(b)]);
  el('#guide').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
