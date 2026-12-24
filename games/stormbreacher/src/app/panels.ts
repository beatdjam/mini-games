// The panels over the picture: paused, defeated, and the result with everyone's names.
import { el, t } from '@engine/core/index.ts';
import { alive } from '../logic/combat.ts';
import { nextMission } from '../data/areas.ts';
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
  if (g.march) return g.why === 'convoy' ? t('tip.convoy') : t(`tip.${g.march.id}`);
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
  // everyone is across, but not every lorry
  if (!g.lostMen && g.march?.trucks.some(o => o.dead)) return t('end.bridgeLorries');
  if (g.march) return g.lostMen ? t(`end.${g.march.id}Few`) : t(`end.${g.march.id}All`);
  if (!g.lostMen) return t('end.beachAll');
  return g.lostMen <= MANY_LOST ? t('end.beachMost') : t('end.beachFew');
}
const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function named(tag: 'b' | 'i' | 's', text: string): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
// `fallen`: everyone who fell since the landing; the last mission reads out all of them
export function showEnd(g: Game, sec: number, fallen: readonly string[]): void {
  const church = g.mission === 'church';
  const next = nextMission(g.mission);
  const men = alive(g);
  const wounded = g.wounded.filter(w => !w.dead);
  const rows: [value: string, words: string][] = [
    [t('end.count', { n: men.length }), t('end.men')],
    [t('end.count', { n: g.lostMen }), t('end.lost')],
    [clock(sec), t('end.time')],
    [String(g.deaths), t('end.retries')],
  ];
  if (g.mission === 'drill') rows.length = 0;
  const trucks = g.march?.trucks ?? [];
  if (trucks.length)
    rows.unshift([t('end.trucksOf', { n: trucks.filter(o => !o.dead).length, of: trucks.length }), t('end.trucks')]);
  if (church) rows.unshift([t('end.count', { n: wounded.length }), t('end.wounded')]);
  el('#end .en').textContent = t(`end.${g.mission}Code`);
  el('#end h2').textContent = t(`end.${g.mission}Title`);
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
    ...(next ? g.fallen : fallen).map(id => named('s', name(id))),
  );
  el('#end .cm').textContent = lastWord(g);
  el('#next').hidden = !next;
  el('#next').textContent =
    g.mission === 'drill' ? t('end.toBeach') : next ? t('end.next', { name: t(`title.${next}`), n: men.length }) : '';
  open('#end', true);
}
