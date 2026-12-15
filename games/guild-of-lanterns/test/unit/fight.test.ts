import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import type { PartySlot, Seat } from '../../src/data/types.ts';
import { STAGE_VIEW } from '../../src/data/view.ts';
import type { BattleEvent } from '../../src/logic/battle.ts';
import { eventLineModel } from '../../src/ui/fight/events.ts';
import { seatRowsModel, type SeatAllyState } from '../../src/ui/fight/seats.ts';

// The party as the page hands it in: a class, a row and a seat. A slot without a seat takes its place in the line.
const seat = (slotSeat: Seat | undefined, at: number): PartySlot => ({
  classKind: at === 3 ? 'mage' : 'swordsman',
  row: slotSeat === undefined || slotSeat <= 3 ? 'front' : 'back',
  seat: slotSeat,
});

function ally(id: string, at: number, alive: boolean): SeatAllyState {
  return { id, seat: at, alive };
}

const labels = new Map([
  ['swordsman-1', '剣士'],
  ['archer-1', '弓使い'],
  ['goblin-1', 'ゴブリン'],
]);

test('the front row sits on top and each row keeps its seats in order', () => {
  const party = [seat(2, 0), seat(1, 1), seat(5, 2), seat(4, 3)];
  const model = seatRowsModel({ party, allies: null, events: null });
  expect(model.rows.map(row => row.row)).toEqual(['front', 'back']);
  expect(model.rows.map(row => row.label)).toEqual([t('row.front'), t('row.back')]);
  expect(model.rows[0]?.cells.map(cell => cell.seat)).toEqual([1, 2]);
  expect(model.rows[1]?.cells.map(cell => cell.seat)).toEqual([4, 5]);
  expect(model.rows.map(row => row.three)).toEqual([false, false]);
});

test('a member without a seat takes its place in the line, and three in a row take the tight chips', () => {
  const party = [seat(undefined, 0), seat(undefined, 1), seat(undefined, 2), seat(undefined, 3)];
  const model = seatRowsModel({ party, allies: null, events: null });
  expect(model.rows[0]?.cells.map(cell => cell.seat)).toEqual([1, 2, 3]);
  expect(model.rows[0]?.three).toBe(true);
  expect(model.rows[1]?.cells.map(cell => cell.seat)).toEqual([4]);
  expect(model.rows[1]?.three).toBe(false);
  // Before the first fight, the seats have no ally yet.
  expect(model.rows[0]?.cells[0]?.entries[0]?.id).toBeNull();
  expect(model.rows[0]?.cells[0]?.entries[0]?.downed).toBe(false);
});

test('members sharing a seat stack: the downed line sits above the living card until all have fallen', () => {
  const party = [seat(2, 0), seat(2, 1)];
  const oneDown = seatRowsModel({
    party,
    allies: [ally('swordsman-1', 2, false), ally('archer-1', 2, true)],
    events: null,
  });
  const cell = oneDown.rows[0]?.cells[0];
  expect(oneDown.rows[0]?.cells).toHaveLength(1);
  expect(cell?.entries.map(entry => entry.index)).toEqual([0, 1]);
  expect(cell?.entries.map(entry => entry.layered)).toEqual([true, false]);
  expect(cell?.entries.map(entry => entry.downed)).toEqual([true, false]);
  expect(cell?.allDowned).toBe(false);

  const allDown = seatRowsModel({
    party,
    allies: [ally('swordsman-1', 2, false), ally('archer-1', 2, false)],
    events: null,
  });
  expect(allDown.rows[0]?.cells[0]?.entries.map(entry => entry.layered)).toEqual([true, true]);
  expect(allDown.rows[0]?.cells[0]?.allDowned).toBe(true);
});

test('a push marks the moved member and leaves the events without both seats out', () => {
  const party = [seat(1, 0), seat(2, 1), seat(4, 2)];
  const events: BattleEvent[] = [
    { actorId: 'swordsman-1', action: 'pushFront', rule: null, targets: [], fromSeat: 2, toSeat: 1 },
    { actorId: 'archer-1', action: 'pushFront', rule: null, targets: [] },
    { actorId: 'mage-1', action: 'attack', rule: 0, targets: [], fromSeat: 4, toSeat: 1 },
  ];
  const model = seatRowsModel({ party, allies: null, events });
  expect([...model.pushed]).toEqual(['swordsman-1']);
});

test('a log line keeps the rule number, the weak point and the crit apart from the names', () => {
  const event: BattleEvent = {
    actorId: 'swordsman-1',
    action: 'attack',
    rule: 0,
    targets: [{ id: 'goblin-1', damage: 12, heal: 0, effect: 'strong', crit: true }],
  };
  const model = eventLineModel(event, labels);
  expect(model.className).toBe('log-line');
  expect(model.plain).toBeNull();
  expect(model.segments).toEqual([
    { text: `剣士 ${t('battle.ruleTag', { n: 1 })}${t('action.attack')} → ` },
    { text: t('battle.damageBefore', { target: 'ゴブリン' }) },
    { text: t('battle.damageValue', { n: 12 }), className: 'log-weak' },
    { text: ` ${t('battle.strong')}`, className: 'log-weak' },
    { text: ` ${t('battle.crit')}`, className: 'log-crit' },
  ]);
  expect(model.segments.map(segment => segment.text).join('')).toBe(
    `剣士 ${t('battle.ruleTag', { n: 1 })}${t('action.attack')} → ゴブリン に 12 ダメージ ${t('battle.strong')} ${t('battle.crit')}`,
  );
});

test('a plain hit still keeps the damage number in its own span, with no color', () => {
  const event: BattleEvent = {
    actorId: 'swordsman-1',
    action: 'attack',
    rule: 0,
    targets: [{ id: 'goblin-1', damage: 5, heal: 0, effect: 'normal', crit: false }],
  };
  const model = eventLineModel(event, labels);
  expect(model.segments[2]).toEqual({ text: t('battle.damageValue', { n: 5 }), className: '' });
  expect(model.segments.map(segment => segment.text).join('')).toBe(
    `剣士 ${t('battle.ruleTag', { n: 1 })}${t('action.attack')} → ゴブリン に 5 ダメージ`,
  );
});

test('a heal and a blocked target read in words', () => {
  const event: BattleEvent = {
    actorId: 'archer-1',
    action: 'heal',
    rule: 0,
    targets: [
      { id: 'swordsman-1', damage: 0, heal: 8, effect: 'normal', crit: false },
      { id: 'goblin-1', damage: 0, heal: 0, effect: 'blocked', crit: false },
    ],
  };
  const model = eventLineModel(event, labels);
  expect(model.segments.map(segment => segment.text).join('')).toBe(
    `弓使い ${t('battle.ruleTag', { n: 1 })}${t('action.heal')} → 剣士 の HP が 8 回復、ゴブリン ${t('battle.blocked')}`,
  );
});

// A colour string from STAGE_VIEW, split into its rgb and alpha parts.
function parseColor(value: string): { rgb: [number, number, number]; alpha: number } {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    return {
      rgb: [0, 2, 4].map(at => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number],
      alpha: 1,
    };
  }
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return { rgb: [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0], alpha: parts[3] ?? 1 };
}

function over(fill: string, background: string): [number, number, number] {
  const front = parseColor(fill);
  const back = parseColor(background).rgb;
  return front.rgb.map((value, at) => value * front.alpha + (back[at] ?? 0) * (1 - front.alpha)) as [
    number,
    number,
    number,
  ];
}

function luminance(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map(value => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: readonly number[]): number {
  const la = luminance(parseColor(a).rgb);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test('the enemy name plate keeps its words at 4.5:1 or more over any backdrop', () => {
  for (const backdrop of ['#000000', '#ffffff']) {
    const fill = over(STAGE_VIEW.plateFill, backdrop);
    expect(contrast(STAGE_VIEW.plateName, fill), `name over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(STAGE_VIEW.plateTag, fill), `HP label and tags over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
    const downed = over(STAGE_VIEW.downedPlate, backdrop);
    expect(contrast(STAGE_VIEW.plateDownedName, downed), `downed name over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
  }
});

test('a hit with nothing to strike says so, and the delayed and moved aim ride after it', () => {
  const event: BattleEvent = {
    actorId: 'swordsman-1',
    action: 'guard',
    rule: null,
    targets: [],
    delayed: true,
    aimMoved: true,
  };
  const model = eventLineModel(event, labels);
  expect(model.segments.map(segment => segment.text).join('')).toBe(
    `剣士 ${t('action.guard')} → ${t('battle.noTarget')} ${t('battle.delayed')} ${t('battle.aimMoved')}`,
  );
  expect(model.segments.slice(-2).map(segment => segment.className)).toEqual(['log-faint', 'log-faint']);
});

test('a stopped cast reads as one plain line, named by its cast', () => {
  const event: BattleEvent = {
    actorId: 'archer-1',
    action: 'attack',
    rule: 1,
    targets: [{ id: 'goblin-1', damage: 4, heal: 0, effect: 'normal', crit: false }],
    interrupted: true,
    interruptedCast: 'heal',
  };
  const model = eventLineModel(event, labels);
  expect(model.className).toBe('log-line log-interrupt');
  expect(model.segments).toEqual([]);
  expect(model.plain).toBe(
    t('battle.interruptLog', {
      actor: '弓使い',
      rule: t('battle.ruleTag', { n: 2 }),
      action: t('action.attack'),
      target: 'ゴブリン',
      cast: t('battle.cast.heal'),
    }),
  );
});
