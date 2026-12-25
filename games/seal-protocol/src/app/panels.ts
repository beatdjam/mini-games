// The panels over the picture: the pause, the end of a dive, and the way between them
import { clockText, el, t } from '@engine/core/index.ts';

import { words } from '../i18n/words.ts';
import type { Lesson } from '../data/ids.ts';
import type { Game, Slot } from '../logic/types.ts';
import { nameOf } from '../view/hud/clueText.ts';
import { make } from '../view/hud/text.ts';

export type Panel = 'title' | 'brief' | 'pause' | 'end';
const PANELS: readonly Panel[] = ['title', 'brief', 'pause', 'end'];
const KEYS = [
  ['key.move', 'learn.move'],
  ['key.run', 'learn.run'],
  ['key.crouch', 'learn.crouch'],
  ['key.aim', 'learn.aim'],
  ['key.fire', 'learn.fire'],
  ['key.reload', 'learn.reload'],
  ['key.ammo', 'learn.ammo'],
  ['key.torch', 'learn.torch'],
  ['key.bell', 'learn.bell'],
  ['key.heal', 'learn.heal'],
  ['key.useHold', 'learn.use'],
  ['key.book', 'learn.book'],
];
export function showPanel(which: Panel | null): void {
  for (const id of PANELS) el(`#${id}`).classList.toggle('on', id === which);
  if (which) document.body.dataset.panel = which;
  else delete document.body.dataset.panel;
}
export function fillPause(): void {
  el('#resume').textContent = t('pause.resume');
  el('#quit').textContent = t('pause.quit');
  delete el('#quit').dataset.sure;
  el('#pause .keys').replaceChildren(
    ...KEYS.map(([key, what]) => {
      const row = make('span');
      row.append(make('kbd', '', t(key)), document.createTextNode(t(what)));
      return row;
    }),
  );
}
// the first press asks, the second one means it
export function surely(button: HTMLElement): boolean {
  if (button.dataset.sure) return true;
  button.dataset.sure = 'yes';
  button.textContent = t('pause.sure');
  return false;
}
function row(name: string, ...values: HTMLElement[]): HTMLElement[] {
  const dd = make('dd');
  dd.append(...values);
  return [make('dt', '', name), dd];
}
// how many slots are left to be found out, by lesson
export const ASKED: Record<Lesson, readonly Slot[]> = {
  1: ['kind', 'bind'],
  2: ['kind', 'bind', 'calm'],
  3: ['kind', 'bind', 'calm', 'place'],
};
export function fillLessons(now: Lesson, pick: (lesson: Lesson) => void): void {
  el('#lessons').replaceChildren(
    make('span', '', t('title.lessons')),
    ...([1, 2, 3] as const).map(n => {
      const b = make('button', n === now ? 'sub on' : 'sub', t(`title.lesson${n}`));
      b.addEventListener('click', () => pick(n));
      return b;
    }),
  );
}
// what to find out, one line for each slot, and what the request tells already
export function fillBrief(g: Game, lesson: Lesson): void {
  const known = (['calm', 'place'] as const).filter(slot => !ASKED[lesson].includes(slot));
  el('#brief ol').replaceChildren(
    ...ASKED[lesson].map(slot => {
      const li = make('li');
      li.append(make('b', '', t(`book.${slot}`)), make('span', '', t(`brief.${slot}`)));
      return li;
    }),
  );
  el('#brief .known').replaceChildren(
    ...known.map(slot => {
      const e = make('span');
      e.append(
        make('small', '', t(slot === 'calm' ? 'brief.relic' : 'brief.spot')),
        document.createTextNode(nameOf(slot, g.truth[slot])),
      );
      return e;
    }),
  );
  el('#brief .has').hidden = !known.length;
}
export function fillEnd(g: Game, lesson: Lesson): void {
  const dead = g.stage === 'dead';
  const sealed = g.anomaly.state === 'sealed' && !dead;
  const w = words();
  el('#end').dataset.how = dead ? 'dead' : sealed ? 'sealed' : 'home';
  el('#end h2').textContent = t(dead ? 'end.dead' : sealed ? 'end.sealed' : 'end.home');
  const next = lesson < 3 ? t(`end.next${lesson}`) : '';
  el('#end .say').textContent = dead ? t('end.deadNote') : sealed ? next : t('end.homeNote');
  const { kind, calm } = g.truth;
  el('#end .story').replaceChildren(
    ...(sealed ? [make('p', '', w.kind[kind].after), make('p', '', w.relic[calm].after)] : []),
  );
  const slots = (['kind', 'bind', 'calm', 'place'] as Slot[]).map(slot => {
    const left: string[] = g.left[slot];
    const names = (sealed ? [g.truth[slot]] : left).map(id => nameOf(slot, id));
    const e = make('span', sealed || left.length === 1 ? 'sure' : 'open');
    e.append(make('small', '', t(`book.${slot}`)), document.createTextNode(names.join(' / ')));
    return e;
  });
  const carried = [...g.relics.map(id => w.relic[id].name), ...g.loot.map(id => w.loot[id]?.name ?? id)];
  const goods = carried.length ? carried.map(name => make('span', '', name)) : [make('span', '', t('end.nothing'))];
  el('#end dl').replaceChildren(
    ...row(t('end.time'), make('span', '', clockText(Math.round(g.t)))),
    ...row(t('end.kills'), make('span', '', String(g.kills))),
    ...(dead ? [] : row(t('end.carried'), ...goods)),
    ...row(t('end.left'), ...slots),
  );
}
