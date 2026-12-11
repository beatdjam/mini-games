import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test("the roster starts with four members, three seats, the bench and each member's numbers", () => {
  showGuildTab('roster');
  // the roster starts with the four: two swordsmen, an archer and a mage. Only three seats are open, and the fourth
  // member waits on the bench.
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(4);
  // The card keeps the member's numbers and leaves the mastery rank off the screen.
  expect(el('#glRoster').querySelectorAll('.roster-mastery')).toHaveLength(0);
  expect(el('#glRoster').textContent ?? '').not.toContain('熟練');
  // Every card carries its member's numbers in a small table: HP, attack, defence, speed and the class's pool.
  for (const card of el('#glRoster').querySelectorAll<HTMLElement>('.roster-member')) {
    expect(card.querySelectorAll('.roster-stat')).toHaveLength(5);
    const hp = card.querySelector<HTMLElement>('[data-stat="hp"] dd')?.textContent ?? '';
    expect(hp).toMatch(/^\d+$/);
  }
  const swordsmanCard = el<HTMLElement>('#glRoster [data-roster-member="swordsman-1"]');
  expect(swordsmanCard.querySelector('[data-stat="spirit"]')).toBeTruthy();
  expect(swordsmanCard.querySelector('[data-stat="mp"]')).toBeNull();
  const mageCardStats = el<HTMLElement>('#glRoster [data-roster-member="mage-1"]');
  expect(mageCardStats.querySelector('[data-stat="mp"]')).toBeTruthy();
  expect(mageCardStats.querySelector('[data-stat="spirit"]')).toBeNull();
  // Each number explains itself only in its title, so the card stays names and numbers.
  const hints: [string, string][] = [
    ['hp', t('guild.statHint.hp')],
    ['atk', t('guild.statHint.atk')],
    ['def', t('guild.statHint.def')],
    ['speed', t('guild.statHint.speed')],
    ['spirit', t('guild.statHint.spirit')],
  ];
  for (const [key, hint] of hints) {
    expect(swordsmanCard.querySelector<HTMLElement>(`[data-stat="${key}"] dd`)?.title).toBe(hint);
    expect(swordsmanCard.textContent ?? '').not.toContain(hint);
  }
  expect(mageCardStats.querySelector<HTMLElement>('[data-stat="mp"] dd')?.title).toBe(t('guild.statHint.mp'));
  const mageRow = el('#glRoster [data-roster-member="mage-1"]');
  expect(mageRow.querySelectorAll('.roster-elements .element-mark')).toHaveLength(2);
  expect(mageRow.textContent).toContain(t('element.fire'));
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 3, max: 3 }));
  expect(el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]').disabled).toBe(true);
  // A full party dims the bench and says why the member cannot go out.
  const benchSwordsman = el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="swordsman-2"]');
  expect(benchSwordsman.classList.contains('benched')).toBe(true);
  expect(el('#glRoster [data-roster-bench] .roster-full-reason').textContent).toBe(t('guild.rosterFull', { max: 3 }));
  // The deployed sit in the board's seat shape, and the empty seats stay dotted.
  expect(el('#glRoster [data-roster-seat="1"] [data-roster-member="swordsman-1"]')).toBeTruthy();
  expect(el('#glRoster [data-roster-seat="4"] [data-roster-member="archer-1"]')).toBeTruthy();
  expect(el('#glRoster [data-roster-seat="5"] [data-roster-member="mage-1"]')).toBeTruthy();
  for (const seat of [2, 3, 6]) {
    expect(el<HTMLElement>(`#glRoster [data-roster-seat="${seat}"]`).classList.contains('empty')).toBe(true);
  }
  // The bench waits in its own row, outside the seats.
  expect(el('#glRoster [data-roster-bench] [data-roster-member="swordsman-2"]')).toBeTruthy();
  expect(el('#glRoster [data-roster-seat="2"] [data-roster-member="swordsman-2"]')).toBeNull();
  // The top line counts the elements the deployed carry: the mage's fire and water.
  expect(el<HTMLElement>('#glRosterSummary [data-element="fire"]').dataset.elementCount).toBe('1');
  expect(el('#glRosterSummary [data-element="fire"]').textContent).toContain(t('element.fire'));
  expect(el<HTMLElement>('#glRosterSummary [data-element="water"]').dataset.elementCount).toBe('1');
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  // Make room, send the swordsman out, then bring the mage back.
  el<HTMLButtonElement>('#glRoster [data-member="mage-1"]').click();
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 2, max: 3 }));
  const deploySwordsman = el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]');
  expect(deploySwordsman.disabled).toBe(false);
  // With room to go out the bench stays bright and its button takes the main look.
  expect(
    el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="swordsman-2"]').classList.contains('benched'),
  ).toBe(false);
  expect(deploySwordsman.classList.contains('primary')).toBe(true);
  expect(el('#glRoster [data-roster-bench] .roster-full-reason')).toBeNull();
  el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]').click();
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 3, max: 3 }));
  // Filling the seats again dims the member left on the bench.
  expect(
    el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="mage-1"]').classList.contains('benched'),
  ).toBe(true);
  el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]').click();
  el<HTMLButtonElement>('#glRoster [data-member="mage-1"]').click();
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 3, max: 3 }));
});

test('the archive lists the starting parts, the members conditions, who reads them, and the locked slots', () => {
  // The archive starts with the common and class conditions, the basic actions and two rule slots.
  showGuildTab('archive');
  const archive = el('#glArchive').textContent ?? '';
  expect(archive).toContain(t('condition.nearestEnemy'));
  expect(archive).toContain(t('condition.flyingEnemy'));
  expect(archive).toContain(t('condition.enemyCountAtLeast'));
  expect(archive).toContain(t('action.attack'));
  expect(archive).toContain(t('guild.archive.slot', { n: 2 }));
  // The part every member starts with names the first two users and counts the rest, with the whole list in its title.
  const nearest = el<HTMLElement>('#glArchive [data-archive-key="condition:nearestEnemy"]');
  expect(nearest.classList.contains('unused')).toBe(false);
  const nearestUsage = nearest.querySelector<HTMLElement>('.archive-usage');
  expect(nearestUsage).not.toBeNull();
  const nearestPlaces = (nearestUsage!.title ?? '').split(t('guild.archive.sep'));
  expect(nearestPlaces.length).toBeGreaterThan(2);
  expect(nearestUsage!.textContent).toBe(
    `${nearestPlaces.slice(0, 2).join(t('guild.archive.sep'))} ${t('guild.archive.more', {
      n: nearestPlaces.length - 2,
    })}`,
  );
  expect(nearestUsage!.textContent).toContain(t('guild.archive.usedBy', { name: t('member.swordsman-1'), n: 1 }));
  expect(nearestUsage!.title).toContain(t('guild.archive.usedBy', { name: t('member.swordsman-2'), n: 1 }));
  // A part no member uses is faint, and the archer's flying answer is held from the start rather than locked.
  expect(el<HTMLElement>('#glArchive [data-archive-key="action:guard"]').classList.contains('unused')).toBe(true);
  const flying = el<HTMLElement>('#glArchive [data-archive-key="condition:flyingEnemy"]');
  expect(flying.classList.contains('locked')).toBe(false);
  // A wider rule slot still to come keeps its lock and names where it comes from.
  const lockedPart = el<HTMLElement>('#glArchive [data-archive-key="slots:3"]');
  expect(lockedPart.classList.contains('locked')).toBe(true);
  expect(lockedPart.textContent).toContain(
    t('guild.archive.source', { league: t('league.novice'), match: t('arena.match.swarm') }),
  );
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive');
});
