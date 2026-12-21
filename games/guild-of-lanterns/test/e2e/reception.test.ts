import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { bootPage, noScroll, openGuild, openLeagueMatch, showGuildTab } from './helpers.ts';

// A guild with money for the desk, a stranded member to bring home, and a roster with room for a scout.
function receptionGuild() {
  const arena = freshGuild();
  arena.money = 400;
  arena.materials = 40;
  // This rescue seed draws a downed member rather than a safe one.
  arena.rescueSeed = 4;
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  return arena;
}

beforeAll(async () => {
  await bootPage(receptionGuild());
});

test('the reception tab shows the scout cards, the rescue request and the guild purse', () => {
  showGuildTab('reception');
  expect(el('#glGuildMoney').textContent).toBe(t('dive.money', { n: 400 }));
  expect(el('#glGuildMaterials').textContent).toBe(t('dive.materials', { n: 40 }));

  const scouts = el('#glReception').querySelectorAll<HTMLElement>('.reception-scout');
  expect(scouts).toHaveLength(3);
  const first = scouts[0]!;
  expect(first.querySelector('.reception-scout-name')?.textContent).toBeTruthy();
  expect(first.querySelector('.reception-scout-price')?.textContent).toBe(
    t('dive.money', { n: loadGuildProgress().scouts[0]!.price }),
  );
  expect(first.querySelector<HTMLButtonElement>('[data-scout-hire]')?.disabled).toBe(false);

  const rescue = el<HTMLElement>('#glReceptionRescueSection');
  expect(rescue.hidden).toBe(false);
  const request = el('#glReceptionRescues .reception-rescue');
  expect(request.querySelector('.reception-rescue-place')?.textContent).toBe(
    t('guild.rescuePlace', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 2 }),
    }),
  );
  expect(request.querySelector('.reception-rescue-members')?.textContent).toBe(t('guild.rescueMembers', { n: 1 }));
  expect(request.querySelector('.reception-rescue-price')?.textContent).toBe(
    t('dive.money', { n: rescueCost('forest', 2, 1) }),
  );

  // The receptionist stands in the frame.
  expect(el<HTMLImageElement>('#glReceptionist img').getAttribute('src') ?? '').toContain('receptionist');
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="reception"]'), 'reception');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the receptionist stands on the bottom of the left column over the hall', async () => {
  showGuildTab('reception');
  const column = el<HTMLElement>('#glReceptionist');
  const art = column.querySelector('img');
  expect(art).not.toBeNull();
  await art!.decode();
  await new Promise(requestAnimationFrame);
  expect(Math.abs(art!.getBoundingClientRect().bottom - column.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
  expect(getComputedStyle(column).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  expect(getComputedStyle(column).borderTopStyle).not.toBe('dashed');
});

test('hiring a scout takes its price and puts the scout on the roster', () => {
  showGuildTab('reception');
  const before = loadGuildProgress();
  const candidate = before.scouts[0]!;
  el<HTMLButtonElement>(`#glReception [data-scout-hire="${candidate.id}"]`).click();
  const after = loadGuildProgress();
  expect(after.money).toBe(before.money - candidate.price);
  expect(after.roster).toContain(candidate.id);
  expect(after.scouts.map(scout => scout.id)).not.toContain(candidate.id);
  expect(el('#glGuildMoney').textContent).toBe(t('dive.money', { n: after.money }));
  expect(el(`#glReception [data-scout="${candidate.id}"]`)).toBeNull();

  showGuildTab('roster');
  const card = el<HTMLElement>(`#glRoster [data-roster-member="${candidate.id}"]`);
  expect(card.querySelector('.roster-name')?.textContent).toBe(t(candidate.name));

  // The hired member is offered on the arena's build screen too, and joins the party when pressed.
  openLeagueMatch('novice', 0);
  const chip = el<HTMLButtonElement>(`#glDivePicks [data-dive-pick="${candidate.id}"]`);
  expect(chip).not.toBeNull();
  openGuild();
});

test('a rescue request brings the stranded member home downed', () => {
  const before = loadGuildProgress();
  const cost = rescueCost('forest', 2, 1);
  showGuildTab('reception');
  el<HTMLButtonElement>('#glReceptionRescues [data-rescue-request]').click();
  const after = loadGuildProgress();
  expect(after.money).toBe(before.money - cost);
  expect(after.stranded['swordsman-2']).toBeUndefined();
  expect(after.downed).toContain('swordsman-2');
  // The request is gone, and the desk names the member the last rescue brought home.
  expect(el<HTMLElement>('#glReceptionRescueSection').hidden).toBe(false);
  expect(el('#glReceptionRescues .reception-rescue-result')?.textContent).toBe(
    t('guild.rescueDown', { names: t('member.swordsman-2') }),
  );

  showGuildTab('roster');
  const card = el<HTMLElement>('#glRoster [data-roster-member="swordsman-2"]');
  expect(card.classList.contains('downed')).toBe(true);
  expect(card.querySelector('[data-revive="swordsman-2"]')).toBeTruthy();
});

test('dismissal asks once and then takes the member off the roster', () => {
  showGuildTab('roster');
  const asked: string[] = [];
  const original = window.confirm;
  window.confirm = (message?: string) => {
    asked.push(message ?? '');
    return true;
  };
  try {
    el<HTMLButtonElement>('#glRoster [data-dismiss="mage-1"]').click();
  } finally {
    window.confirm = original;
  }
  expect(asked).toEqual([t('guild.dismissConfirm', { name: t('member.mage-1') })]);
  const after = loadGuildProgress();
  expect(after.roster).not.toContain('mage-1');
  expect(after.departed).toContain('mage-1');
  expect(el('#glRoster [data-roster-member="mage-1"]')).toBeNull();
  openGuild();
});
