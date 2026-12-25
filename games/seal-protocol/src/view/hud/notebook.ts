// The notebook: the protocol on the left page (what is left, what is crossed off and why), what was found on the right
// one. Time goes on while it is open.
import { el, lang, t } from '@engine/core/index.ts';
import { CALMS, KINDS, PLACES, SEALS } from '../../data/ids.ts';
import { words } from '../../i18n/words.ts';
import type { Clue, Game, Slot } from '../../logic/types.ts';
import { clueWords, nameOf, propWords, whyOut } from './clueText.ts';
import { type Guide, SLOTS } from './guide.ts';
import { createMap } from './map.ts';
import { make } from './text.ts';

const CANDIDATES: Record<Slot, readonly string[]> = { kind: KINDS, bind: SEALS, calm: CALMS, place: PLACES };
const HOW: Record<Slot, string> = { kind: 'howKind', bind: 'howBind', calm: 'howCalm', place: 'howPlace' };
const MAP_EVERY = 0.2; // s
type Tab = 'clues' | 'map';

// a ring drawn by hand around the chosen word
const RING =
  '<svg class="ring" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M12 9C34 1 78 1 92 13C103 26 74 38 44 37C16 36 -2 27 5 15C10 8 30 4 58 5"/></svg>';

export type Pick = (slot: Slot, value: string | null) => void;
export interface Notebook {
  // `calm`: the first reading, with the dive standing still. It opens at the plan, with one room marked
  draw: (g: Game, open: boolean, calm: boolean, dt: number) => void;
  reset: () => void;
}
export function createNotebook(guide: Guide, pick: Pick, close: () => void): Notebook {
  const box = el('#book');
  const map = createMap();
  let tab: Tab = 'clues';
  let drawn = '';
  let mapT = 0;
  let first = false;
  const plan = (g: Game): HTMLElement => map.draw(g, guide.aim()?.room.id ?? null, first);

  function row(g: Game, slot: Slot): HTMLElement {
    const line = make('section');
    const head = make('header');
    head.append(make('h3', '', t(`book.${slot}`)));
    const left: string[] = g.left[slot];
    const chosen = g.chosen[slot];
    const sure = left.length === 1;
    if (!sure) head.append(make('small', '', t(`book.${HOW[slot]}`)));
    const list = make('div', 'list');
    const reasons = new Map<string, string[]>(); // the names that are out, by the reason
    for (const id of CANDIDATES[slot]) {
      const out = !left.includes(id);
      const b = make(
        'button',
        `${out ? 'out' : ''}${chosen === id ? ` on${sure ? ' sure' : ''}` : ''}`,
      ) as HTMLButtonElement;
      b.type = 'button';
      b.append(make('span', '', nameOf(slot, id)));
      if (slot === 'calm' && g.relics.some(r => r === id)) b.append(make('em', '', t('book.have')));
      if (chosen === id) b.insertAdjacentHTML('beforeend', RING);
      b.disabled = out || sure;
      b.addEventListener('click', () => pick(slot, chosen === id ? null : id));
      list.append(b);
      if (out) {
        const why = whyOut(g, slot, id);
        reasons.set(why, [...(reasons.get(why) ?? []), nameOf(slot, id)]);
      }
    }
    const told = make('ul');
    for (const [why, names] of reasons) {
      const li = make('li');
      li.append(make('b', '', names.join(' / ')), make('span', '', why));
      told.append(li);
    }
    line.append(head, list);
    if (slot === 'kind' && sure) {
      const { rule, lure } = words().kind[g.left.kind[0]];
      line.append(make('p', 'rule', rule), make('p', 'rule', lure));
    }
    line.append(told);
    return line;
  }
  function known(g: Game, given: readonly Slot[]): HTMLElement {
    const e = make('div', 'given');
    e.append(make('h3', '', t('book.given')));
    for (const slot of given) {
      const line = make('p');
      line.append(make('small', '', t(`book.${slot}`)), make('b', '', nameOf(slot, g.chosen[slot] ?? '')));
      e.append(line);
    }
    return e;
  }
  function foot(g: Game): HTMLElement {
    const open = SLOTS.filter(s => !g.chosen[s]).length;
    const { calm } = g.chosen;
    if (open) return make('p', 'foot', t('book.open', { n: open }));
    if (calm && !g.relics.includes(calm) && !g.altar)
      return make('p', 'foot', t('book.needRelic', { relic: nameOf('calm', calm) }));
    return make('p', 'foot ready', t('book.ready'));
  }
  function entry(title: string, body: string, note = ''): HTMLElement {
    const e = make('article');
    e.append(make('h4', '', title), make('p', '', body));
    if (note) e.append(make('p', 'why', note));
    return e;
  }
  function clueEntry(g: Game, c: Clue): HTMLElement | [] {
    const w = clueWords(g, c);
    return w ? entry(w.title, w.body, c.ruledOut ? t('hud.ruled', { name: nameOf(c.slot, c.ruledOut) }) : '') : [];
  }
  // papers that crossed nothing off are kept too, for what they tell
  function spares(g: Game): HTMLElement[] {
    const told = new Set(g.clues.filter(c => c.slot === 'calm').map(c => c.what));
    return g.props.flatMap(q => {
      if (q.kind !== 'paper' || !q.done || told.delete(q.what)) return [];
      const w = propWords(g, q, null);
      return w ? entry(w.title, w.body) : [];
    });
  }
  function clues(g: Game): HTMLElement {
    const page = make('div', 'found');
    const found = [...g.clues].reverse().flatMap(c => clueEntry(g, c));
    const relics = g.relics.map(id => entry(words().relic[id].name, words().relic[id].body));
    const loot = g.loot.flatMap(id => {
      const w = words().loot[id];
      return w ? entry(w.name, w.body) : [];
    });
    found.push(...spares(g));
    if (!found.length && !relics.length && !loot.length) page.append(make('p', 'none', t('book.none')));
    page.append(...found);
    if (relics.length || loot.length) page.append(make('h3', '', t('book.carry')), ...relics, ...loot);
    return page;
  }
  function tabs(): HTMLElement {
    const nav = make('nav');
    for (const id of ['clues', 'map'] as const) {
      const b = make('button', id === tab ? 'on' : '', t(`book.${id}`));
      b.addEventListener('click', () => {
        tab = id;
        drawn = '';
      });
      nav.append(b);
    }
    return nav;
  }
  function build(g: Game): void {
    const scrolled = box.querySelector('.found')?.scrollTop ?? 0;
    const given = guide.given();
    const asked = SLOTS.filter(s => !given.includes(s));
    const left = make('div', `page left ${asked.length < SLOTS.length ? 'few' : ''}`);
    left.append(make('h2', '', t('book.title')), ...asked.map(s => row(g, s)));
    if (given.length) left.append(known(g, given));
    left.append(foot(g));
    const right = make('div', 'page right');
    right.append(tabs(), tab === 'map' ? plan(g) : clues(g));
    const shut = make('button', 'shut');
    shut.append(make('kbd', '', t('key.book')), make('span', '', t('book.close')));
    shut.addEventListener('click', close);
    const still = make('p', 'still', first ? t('book.still') : '');
    const spread = make('div', 'spread');
    spread.append(left, right);
    const under = make('div', 'under');
    under.append(still, shut);
    box.replaceChildren(spread, under);
    const list = box.querySelector('.found');
    if (list) list.scrollTop = scrolled;
  }
  return {
    draw(g, open, calm, dt) {
      map.visit(g);
      if (box.hidden === open) {
        box.hidden = !open;
        if (calm) tab = 'map';
        first = calm;
        drawn = '';
      }
      if (!open) return;
      const now = JSON.stringify([
        lang,
        tab,
        g.left,
        g.chosen,
        g.clues.length,
        g.props.filter(q => q.done).length,
        g.relics,
        g.loot,
        !!g.altar,
      ]);
      mapT -= dt;
      const mapDue = tab === 'map' && mapT <= 0;
      if (now === drawn && !mapDue) return;
      if (now === drawn) box.querySelector('.plan')?.replaceWith(plan(g));
      else build(g);
      mapT = MAP_EVERY;
      drawn = now;
    },
    reset() {
      map.clear();
      drawn = '';
    },
  };
}
