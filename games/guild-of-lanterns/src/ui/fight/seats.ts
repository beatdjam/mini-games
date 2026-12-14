// The fight screen's member cards: the front row above the back row, one card for each member. A card carries the face,
// name and seat, HP bar and numbers, action bar, and one chip for each rule with the count this battle chose it. The
// rows, the members who share a seat and the pushes are a pure model; the draw functions below make the DOM from it.
import { el, t } from '@engine/core/index.ts';
import type { ActionKind, GambitRule } from '../../data/gambits.ts';
import type { GuildMember } from '../../data/roster.ts';
import { seatRow } from '../../data/roster.ts';
import type { PartySlot, Row } from '../../data/types.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import type { BattleEvent, Combatant } from '../../logic/battle.ts';
import type { BattleTally } from '../../logic/tally.ts';
import { memberFaceUrl } from '../members.ts';
import { seatBar } from '../parts/bars.ts';
import { fightChip } from '../parts/chips.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { actionLabel, fallbackSentence, ruleSentence, type RuleTextInput } from '../screens/rules.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The status tags sit in the name row, so a member with many of them keeps the card's height. Two tags show and the
// rest fold into one more tag; the title carries the whole list.
const SEAT_MARK_LIMIT = 2;
// A card with this many rules gets the tighter chip rows, so the third rule still fits the card's height.
const SEAT_COMPACT_RULES = 3;

// The part of a run's ally that decides where its card stands: its seat and whether it still stands.
export interface SeatAllyState {
  id: string;
  seat: number | null;
  alive: boolean;
}

// The push that moved a member into the other row, so its card can slide from the old seat to the new one.
export type SeatPush = Pick<BattleEvent, 'action' | 'actorId' | 'fromSeat' | 'toSeat'>;

export interface SeatRowsInput {
  party: readonly PartySlot[];
  // The run's allies while a fight is on, or the last run's after it ends. Left out before the first fight.
  allies: readonly SeatAllyState[] | null;
  events: readonly SeatPush[] | null;
}

export interface SeatEntryModel {
  index: number;
  seat: number;
  id: string | null;
  downed: boolean;
  // A downed member keeps its old seat beside the member pushed into it, as a thin line above the living one.
  layered: boolean;
}

export interface SeatCellModel {
  seat: number;
  entries: SeatEntryModel[];
  // Every member sharing the seat has fallen: the small cards line up side by side.
  allDowned: boolean;
}

export interface SeatRowModel {
  row: Row;
  label: string;
  cells: SeatCellModel[];
  // Three cards in a row leave less width for the chips, so that row drops the chip words one step.
  three: boolean;
}

export interface SeatRowsModel {
  rows: SeatRowModel[];
  // The members whose card moved to the other row in this run.
  pushed: Set<string>;
}

// The seats the screen shows: the front row on top, the back row below, one cell for each seat. A member pushed into
// the other row joins that row. When every member sharing a seat has fallen, no card stays at full size.
export function seatRowsModel(input: SeatRowsInput): SeatRowsModel {
  const pushed = new Set<string>();
  for (const event of input.events ?? []) {
    if (event.action === 'pushFront' && event.fromSeat && event.toSeat) pushed.add(event.actorId);
  }
  const entries: SeatEntryModel[] = input.party.map((slot, index) => {
    const ally = input.allies?.[index] ?? null;
    return {
      index,
      seat: ally?.seat ?? slot.seat ?? index + 1,
      id: ally?.id ?? null,
      downed: ally !== null && !ally.alive,
      layered: false,
    };
  });
  const rows: SeatRowModel[] = [];
  for (const row of ['front', 'back'] as const) {
    const rowEntries = entries.filter(entry => seatRow(entry.seat) === row).sort((a, b) => a.seat - b.seat);
    if (!rowEntries.length) continue;
    const cells: SeatCellModel[] = [];
    for (const entry of rowEntries) {
      const last = cells[cells.length - 1];
      if (last && last.seat === entry.seat) last.entries.push(entry);
      else cells.push({ seat: entry.seat, entries: [entry], allDowned: false });
    }
    for (const cell of cells) {
      const shared = cell.entries.length > 1;
      for (const entry of cell.entries) entry.layered = shared && entry.downed;
      cell.allDowned = shared && cell.entries.every(entry => entry.downed);
    }
    rows.push({ row, label: t(`row.${row}`), cells, three: cells.length >= 3 });
  }
  return { rows, pushed };
}

// The state the cards read: the seats, and for each member its face, name, rules, counts and light.
export interface FightSeatsInput extends SeatRowsInput {
  // The run's own ally at an index, with its HP, gauge and marks.
  allyAt(index: number): Combatant | null;
  memberAt(index: number): GuildMember | null;
  memberNameAt(index: number): string;
  // The builder's rules for the slot, read when no run carries the member.
  rulesAt(index: number): readonly GambitRule[];
  fallbackAt(index: number): ActionKind;
  hits: BattleTally | null;
  litChip(memberIndex: number, slotIndex: number): boolean;
  acting(memberIndex: number): boolean;
  // The rule each member last fired, kept beside its card until the next action replaces it.
  lastRuleAt(actorId: string): number | null | undefined;
  selected(allyId: string): boolean;
  onToggleSelect(allyId: string): void;
  text: RuleTextInput;
  gaugeMax: number;
  // A pushed card slides from its old seat to the new one; the instant speed draws no motion.
  animate: boolean;
}

// Draw the member cards from the model. After the battle ends, the last run keeps the cards at their last HP and counts.
export function renderFightSeats(input: FightSeatsInput): void {
  const box = $('glFightSeats');
  // The old card positions let a pushed card slide from its old seat to the new one.
  const before = new Map<string, DOMRect>();
  for (const card of box.querySelectorAll<HTMLElement>('.seat[data-id]')) {
    const id = card.dataset.id;
    if (id) before.set(id, card.getBoundingClientRect());
  }
  const model = seatRowsModel(input);
  box.replaceChildren();
  for (const rowModel of model.rows) {
    const line = document.createElement('div');
    line.className = `seat-row seat-row-${rowModel.row}`;
    if (rowModel.three) line.classList.add('seat-row-three');
    const label = document.createElement('span');
    label.className = 'seat-row-label';
    label.textContent = rowModel.label;
    const grid = document.createElement('div');
    grid.className = 'seat-grid';
    // A row of one or two cards keeps each card within half the row, so a lone member does not stretch across it.
    grid.style.gridTemplateColumns = `repeat(${Math.max(2, rowModel.cells.length)}, minmax(0, 1fr))`;
    for (const cell of rowModel.cells) {
      const cards = cell.entries.map(entry => {
        const card = seatCard(input, entry);
        if (entry.layered) card.classList.add('seat-layered');
        return card;
      });
      if (cards.length === 1) {
        grid.append(cards[0]);
        continue;
      }
      const stack = document.createElement('div');
      stack.className = 'seat-stack';
      // Two fallen members in one seat are drawn as two small cards beside each other, not one over the other.
      if (cell.allDowned) stack.classList.add('seat-stack-downed');
      stack.append(...cards);
      grid.append(stack);
    }
    line.append(label, grid);
    box.append(line);
  }
  // A chip whose words wrap onto a second line drops one size step, so a narrow card still shows the whole sentence.
  for (const chip of box.querySelectorAll<HTMLElement>('.fight-chip')) {
    const words = chip.querySelector<HTMLElement>('.fight-chip-text');
    if (!words) continue;
    const lineHeight = Number.parseFloat(getComputedStyle(words).lineHeight);
    if (lineHeight > 0 && words.getBoundingClientRect().height > lineHeight * 1.5) {
      chip.classList.add('fight-chip-small');
    }
  }
  if (model.pushed.size && input.animate) {
    for (const card of box.querySelectorAll<HTMLElement>('.seat[data-id]')) {
      const id = card.dataset.id;
      if (!id || !model.pushed.has(id)) continue;
      const from = before.get(id);
      if (!from) continue;
      const to = card.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const anim = card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
        duration: VIEW_TUNE.pushSec * 1000,
        easing: 'ease-out',
      });
      anim.onfinish = () => card.removeAttribute('style');
    }
  }
}

function seatCard(input: FightSeatsInput, entry: SeatEntryModel): HTMLElement {
  const { index, seat } = entry;
  const ally = input.allyAt(index);
  const item = document.createElement('div');
  item.className = 'seat';
  item.dataset.seat = String(seat);
  if (ally) {
    item.dataset.id = ally.id;
    if (!ally.alive) item.classList.add('downed');
    if (input.selected(ally.id)) item.classList.add('selected');
    item.addEventListener('click', () => input.onToggleSelect(ally.id));
  }
  // The member who just moved keeps a thin amber line at its left edge while its chip glows.
  if (input.acting(index)) item.classList.add('act');
  const classKind = ally?.classKind ?? input.party[index]?.classKind ?? 'swordsman';

  const memberId = input.memberAt(index)?.id;
  const faceUrl = memberId ? memberFaceUrl(memberId) : null;
  let emblem: HTMLElement;
  if (faceUrl) {
    emblem = faceImage({ className: 'seat-emblem', src: faceUrl, hidden: true });
  } else {
    const span = document.createElement('span');
    span.className = 'seat-emblem';
    span.style.setProperty('--gl-emblem-url', `url(${emblemImage(classKind)})`);
    emblem = span;
  }

  const body = document.createElement('div');
  body.className = 'seat-body';
  const head = document.createElement('div');
  head.className = 'seat-head';
  const name = document.createElement('span');
  name.className = 'seat-name';
  name.textContent = input.memberNameAt(index);
  const cls = document.createElement('span');
  cls.className = 'seat-class';
  cls.textContent = t('battle.seatLabel', { row: t(`row.${seatRow(seat)}`), seat });
  head.append(name, cls);
  const held = ally ? input.lastRuleAt(ally.id) : undefined;
  if (held !== undefined && held !== null) {
    const rule = document.createElement('span');
    rule.className = 'rule-badge seat-rule';
    rule.textContent = t('battle.ruleTag', { n: held + 1 }).trim();
    head.append(rule);
  }
  body.append(head);

  body.append(seatBar('hp', t('battle.hpLabel'), ally?.hp ?? null, ally?.maxHp ?? null));
  if (ally) {
    if (ally.maxMp > 0) body.append(seatBar('mp', t('battle.mpLabel'), ally.mp, ally.maxMp));
    else if (ally.maxSpirit > 0) body.append(seatBar('spirit', t('battle.spiritLabel'), ally.spirit, ally.maxSpirit));
    const marks: { text: string; interrupt?: boolean }[] = [];
    if (ally.taunting) marks.push({ text: t('field.taunt') });
    if (ally.guarding) marks.push({ text: t('field.guard') });
    if (ally.covering) marks.push({ text: t('field.cover') });
    if (ally.slowTimer > 0) marks.push({ text: t('field.slow') });
    if (ally.wardTimer > 0) marks.push({ text: t('field.ward') });
    if (ally.classKind === 'archer' && ally.interrupts > 0) {
      marks.push({ text: t('field.interrupts', { n: ally.interrupts }), interrupt: true });
    }
    if (marks.length) head.append(seatMarks(marks));
  }

  const action = document.createElement('div');
  action.className = 'fight-action';
  const untilLabel = document.createElement('span');
  untilLabel.className = 'fight-action-label';
  untilLabel.textContent = t('battle.actionUntil');
  const gauge = document.createElement('div');
  gauge.className = 'seat-gauge gl-bar gl-bar-action';
  const gaugeFill = document.createElement('span');
  const gaugeRatio = ally ? Math.max(0, Math.min(1, ally.gauge / input.gaugeMax)) : 0;
  gaugeFill.style.width = `${gaugeRatio * 100}%`;
  gauge.append(gaugeFill);
  if (ally && ally.slowTimer > 0) gauge.classList.add('slowed');
  action.append(untilLabel, gauge);
  body.append(action);

  const chips = document.createElement('div');
  chips.className = 'fight-rules';
  const rules = ally?.gambitRules ?? input.rulesAt(index);
  if (rules.length + 1 >= SEAT_COMPACT_RULES) chips.classList.add('fight-rules-many');
  rules.forEach((rule, slot) => {
    const count = input.hits?.hits[index]?.[slot] ?? 0;
    chips.append(
      fightChip({
        index,
        slot,
        text: `${slot + 1} ${actionLabel(rule.then, input.text)}`,
        title: ruleSentence(rule.when, rule.then, input.text),
        count,
        lit: input.litChip(index, slot),
      }),
    );
  });
  // The fixed last row keeps its chip after the numbered rules, with no count of its own.
  const fallback = ally?.fallbackAction ?? input.fallbackAt(index);
  chips.append(
    fightChip({
      index,
      slot: -1,
      text: `${t('builder.ruleOther')} ${actionLabel(fallback, input.text)}`,
      title: fallbackSentence(fallback, input.text),
      count: null,
      lit: false,
    }),
  );
  body.append(chips);

  item.append(emblem, body);
  if (ally && !ally.alive) {
    const down = document.createElement('span');
    down.className = 'seat-down';
    down.textContent = t('field.downed');
    item.append(down);
  }
  return item;
}

function seatMarks(marks: readonly { text: string; interrupt?: boolean }[]): HTMLElement {
  const box = document.createElement('span');
  box.className = 'seat-marks';
  box.title = marks.map(mark => mark.text).join(t('list.sep'));
  for (const mark of marks.slice(0, SEAT_MARK_LIMIT)) {
    const tag = document.createElement('span');
    tag.className = mark.interrupt ? 'seat-mark seat-interrupt' : 'seat-mark';
    tag.textContent = mark.text;
    if (!mark.interrupt) tag.style.color = VIEW_TUNE.statusMarkColor;
    box.append(tag);
  }
  if (marks.length > SEAT_MARK_LIMIT) {
    const more = document.createElement('span');
    more.className = 'seat-mark seat-mark-more';
    more.textContent = t('battle.statusMore', { n: marks.length - SEAT_MARK_LIMIT });
    more.style.color = VIEW_TUNE.statusMarkColor;
    box.append(more);
  }
  return box;
}
