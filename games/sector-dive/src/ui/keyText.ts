// The keys assigned now, written out for the screens.
import { keyLabel, keysOf } from '@engine/ui/index.ts';

// an action's keys as text for screens: "W / ↑" (all of them) or only the one at `index`; "-" when there is none
export function keyText(action: string, index?: number): string {
  const list = keysOf(action).map(keyLabel);
  const shown = index === undefined ? list : list.slice(index, index + 1);
  return shown.length ? shown.join(' / ') : '-';
}
// the four move keys written in a row: "WASD" (the first key of forward, left, back, right)
export const moveKeysText = (): string => ['forward', 'left', 'back', 'right'].map(a => keyText(a, 0)).join('');
