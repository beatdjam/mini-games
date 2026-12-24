// The panels over the picture: paused, defeated, and the result with everyone's names.
import { el, t } from '@engine/core/index.ts';
import { alive } from '../logic/combat.ts';
import type { Game } from '../logic/types.ts';

const MANY_LOST = 7; // up to this many fallen on the beach, the sergeant thanks you

const open = (id: string, on: boolean): void => void el(id).classList.toggle('on', on);
export const isOpen = (id: '#pause' | '#lost' | '#end'): boolean => el(id).classList.contains('on');

// `lockFailed`: the browser would not take the mouse, so a click has to go on
export function showPause(on: boolean, lockFailed = false): void {
  open('#pause', on);
  el('#resume').textContent = lockFailed ? t('pause.lock') : t('pause.resume');
}
function tipFor(g: Game): string {
  if (g.mission === 'church') return g.night.part > 0 ? t(`tip.night${g.night.part}`) : t('tip.default');
  if (g.why === 'squad') return t('tip.squad');
  return g.zone === 3 ? t('tip.gate') : t('tip.default');
}
export function showLost(g: Game): void {
  el('#lost h2').textContent = t(`lost.${g.why ?? 'mech'}`);
  el('#lost .tip').textContent = tipFor(g);
  open('#lost', true);
}
export const hideLost = (): void => open('#lost', false);
export const hideEnd = (): void => open('#end', false);

function lastWord(g: Game): string {
  if (g.mission === 'drill') return t('end.drillWord');
  if (g.mission === 'church') return g.lostMen ? t('end.churchFew') : t('end.churchAll');
  if (!g.lostMen) return t('end.beachAll');
  return g.lostMen <= MANY_LOST ? t('end.beachMost') : t('end.beachFew');
}
const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function named(tag: 'b' | 'i' | 's', text: string): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
export function showEnd(g: Game, sec: number): void {
  const church = g.mission === 'church';
  const men = alive(g);
  const wounded = g.wounded.filter(w => !w.dead);
  const rows: [value: string, words: string][] = [
    [t('end.count', { n: men.length }), t('end.men')],
    [t('end.count', { n: g.lostMen }), t('end.lost')],
    [clock(sec), t('end.time')],
    [String(g.deaths), t('end.retries')],
  ];
  if (g.mission === 'drill') rows.length = 0;
  if (church) rows.unshift([t('end.count', { n: wounded.length }), t('end.wounded')]);
  const [code, title] = {
    drill: [t('end.drillCode'), t('end.drillTitle')],
    beach: [t('end.beachCode'), t('end.beachTitle')],
    church: [t('end.churchCode'), t('end.churchTitle')],
  }[g.mission];
  el('#end .en').textContent = code;
  el('#end h2').textContent = title;
  el('#end .res').replaceChildren(
    ...rows.map(([value, words]) => {
      const cell = document.createElement('div');
      const note = document.createElement('span');
      note.textContent = words;
      cell.append(named('b', value), note);
      return cell;
    }),
  );
  const name = (id: string): string => t(`name.${id}`);
  el('#end .names').replaceChildren(
    ...men.map(m => named('b', m.vet ? t('end.vet', { name: name(m.name) }) : name(m.name))),
    ...wounded.map(w => named('i', name(w.name))),
    ...g.fallen.map(id => named('s', name(id))),
  );
  el('#end .cm').textContent = lastWord(g);
  el('#next').hidden = church;
  el('#next').textContent = g.mission === 'drill' ? t('end.toBeach') : t('end.next', { n: men.length });
  open('#end', true);
}
