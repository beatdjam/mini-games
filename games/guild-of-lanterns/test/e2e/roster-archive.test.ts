import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { memberLevelProgress } from '../../src/logic/arena.ts';
import { freshGuild } from '../fixtures.ts';
import { describeAction } from '../../src/ui/describe.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const guild = freshGuild();

beforeAll(async () => {
  await bootPage(guild);
});

test('the roster keeps four small cards, three seats and the bench, with each level against its cap', () => {
  showGuildTab('roster');
  // the roster starts with the four: two swordsmen, an archer and a mage. Only three seats are open, and the fourth
  // member waits on the bench.
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(4);
  // The card leaves the mastery rank and every number but the level off its face.
  expect(el('#glRoster').querySelectorAll('.roster-mastery')).toHaveLength(0);
  expect(el('#glRoster').textContent ?? '').not.toContain('熟練');
  expect(el('#glRoster').querySelectorAll('.roster-stats')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('.roster-skills')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('.roster-rule')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('[data-skill]')).toHaveLength(0);
  for (const card of el('#glRoster').querySelectorAll<HTMLElement>('.roster-member')) {
    const id = card.dataset.rosterMember ?? '';
    const path = memberLevelProgress(guild, id);
    expect(card.querySelector('.roster-meta')?.textContent).not.toBe('');
    expect(card.querySelector('.roster-level')?.textContent).toBe(
      t('guild.levelOfCap', { n: path.level, cap: path.cap }),
    );
  }
  // The seat shape already says who goes out, so the card carries no mark, and the buttons speak of playing and bench.
  expect(el('#glRoster').querySelectorAll('.roster-mark')).toHaveLength(0);
  expect(el('#glRoster [data-member="swordsman-1"]').textContent).toBe(t('guild.undeploy'));
  expect(el('#glRoster [data-member="swordsman-2"]').textContent).toBe(t('guild.deploy'));
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 3, max: 3 }));
  expect(el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]').disabled).toBe(true);
  // A full party dims the bench and keeps the reason on a hover.
  const benchSwordsman = el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="swordsman-2"]');
  expect(benchSwordsman.classList.contains('benched')).toBe(true);
  expect(benchSwordsman.title).toBe(t('guild.rosterFull', { max: 3 }));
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

test('a press on the face or name opens the detail with the numbers, conditions and skills', () => {
  showGuildTab('roster');
  const card = el<HTMLElement>('#glRoster [data-roster-member="swordsman-1"]');
  expect(card.querySelector('.roster-stats')).toBeNull();
  expect(card.querySelector('[data-skill]')).toBeNull();
  // The face and the name are the card's two ways in.
  expect(card.querySelector('.roster-open-face')).toBeTruthy();
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.getClientRects().length).toBeGreaterThan(0);
  expect(detail.querySelector('.roster-detail-name')?.textContent).toBe(t('member.swordsman-1'));
  // Every number keeps its one-line hint in the title, and the swordsman spends spirit, not MP.
  for (const [key, hint] of [
    ['hp', t('guild.statHint.hp')],
    ['atk', t('guild.statHint.atk')],
    ['def', t('guild.statHint.def')],
    ['speed', t('guild.statHint.speed')],
    ['spirit', t('guild.statHint.spirit')],
  ] as [string, string][]) {
    const value = detail.querySelector<HTMLElement>(`[data-stat="${key}"] dd`);
    expect(value?.textContent).toMatch(/^\d+$/);
    expect(value?.title).toBe(hint);
  }
  expect(detail.querySelector('[data-stat="mp"]')).toBeNull();
  // The pace and the personal cap stand beside the experience band.
  expect(detail.querySelector('.roster-detail-growth')?.textContent).toBe(t('growth.early'));
  expect(detail.querySelector<HTMLElement>('.roster-detail-cap')?.textContent).toBe(t('guild.level', { n: 30 }));
  // The skills it holds come as chips, and a press puts the one-line effect under them.
  const skill = detail.querySelector<HTMLButtonElement>('[data-roster-skill="heavyBlow"]');
  expect(skill?.textContent).toBe(t('action.heavyBlow'));
  expect(detail.querySelector('.roster-detail-effect')?.textContent).toBe('');
  skill!.click();
  expect(el('#glRosterDetail .roster-detail-effect').textContent).toBe(describeAction('heavyBlow'));
  // The conditions it carries are named, with the one-line rule on a hover.
  const condition = el<HTMLElement>('#glRosterDetail [data-condition="lowestHpEnemy"]');
  expect(condition.textContent).toBe(t('condition.lowestHpEnemy'));
  expect(condition.title).not.toBe('');
  // The skills still to come hide their names and keep only the conquests until their rank.
  const future = [...el('#glRosterDetail').querySelectorAll<HTMLElement>('.roster-detail-future-row')];
  expect(future.map(row => row.dataset.rank)).toEqual(['2', '3', '4']);
  expect(future[0]!.querySelector('.roster-detail-unknown')?.textContent).toBe(t('guild.detail.unknown'));
  expect(future[0]!.querySelector('.roster-detail-away')?.textContent).toBe(t('guild.detail.conquestsUntil', { n: 1 }));
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(el('#glRosterDetail')).toBeNull();
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
});

test('the archive lists the starting parts, their holders, and the locked slots', () => {
  // The archive starts with the common and class conditions, the basic actions and two rule slots.
  showGuildTab('archive');
  const archive = el('#glArchive').textContent ?? '';
  expect(archive).toContain(t('condition.nearestEnemy'));
  expect(archive).toContain(t('condition.flyingEnemy'));
  expect(archive).toContain(t('condition.enemyCountAtLeast'));
  expect(archive).toContain(t('action.attack'));
  expect(archive).toContain(t('guild.archive.slot', { n: 2 }));
  // The archive names who holds a part, not which rules read it.
  expect(el('#glArchive').querySelectorAll('.archive-usage')).toHaveLength(0);
  // A part every member holds stands for all of them in one word.
  const nearest = el<HTMLElement>('#glArchive [data-archive-key="condition:nearestEnemy"]');
  expect(nearest.querySelectorAll('.archive-face')).toHaveLength(0);
  expect(nearest.querySelector<HTMLElement>('.archive-all')?.textContent).toBe(t('guild.archive.all'));
  // A condition the swordsmen carry shows their faces, each with the member's name in its title.
  const targeting = el<HTMLElement>('#glArchive [data-archive-key="condition:enemyTargetingSelf"]');
  const targetingFaces = [...targeting.querySelectorAll<HTMLImageElement>('.archive-face')];
  expect(targetingFaces.map(face => face.title)).toEqual([t('member.swordsman-1'), t('member.swordsman-2')]);
  // An action belongs to the members who can put it in a rule: the two cautious members take the step back.
  const back = el<HTMLElement>('#glArchive [data-archive-key="action:moveBack"]');
  const backFaces = [...back.querySelectorAll<HTMLImageElement>('.archive-face')];
  expect(backFaces.map(face => face.title)).toEqual([t('member.swordsman-2'), t('member.mage-1')]);
  // No part is dimmed for going unused.
  expect(back.classList.contains('unused')).toBe(false);
  expect(el<HTMLElement>('#glArchive [data-archive-key="action:guard"]').classList.contains('unused')).toBe(false);
  // The archer's flying answer is held from the start, and a condition never waits behind a reward lock. The cleric's
  // conditions wait until the cleric joins.
  const flying = el<HTMLElement>('#glArchive [data-archive-key="condition:flyingEnemy"]');
  expect(flying.classList.contains('locked')).toBe(false);
  expect(el('#glArchive').querySelector('[data-archive-key^="condition:"].locked')).toBeNull();
  expect(el('#glArchive').querySelector('[data-archive-key="condition:allyHpBelow"]')).toBeNull();
  // A wider rule slot still to come keeps its lock and names where it comes from.
  const lockedPart = el<HTMLElement>('#glArchive [data-archive-key="slots:3"]');
  expect(lockedPart.classList.contains('locked')).toBe(true);
  expect(lockedPart.textContent).toContain(
    t('guild.archive.source', { league: t('league.novice'), match: t('arena.match.swarm') }),
  );
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive');
});
