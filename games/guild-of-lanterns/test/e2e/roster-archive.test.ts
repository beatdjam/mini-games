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

test('the roster lists every member with its level and the arena party mark, and keeps no seats or bench', () => {
  showGuildTab('roster');
  // The roster starts with the four: two swordsmen, an archer and a mage.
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
  // The arena party carries its own mark, and the fourth member carries none.
  expect(el('#glRoster').querySelectorAll('[data-mark="arena"]')).toHaveLength(3);
  expect(el('#glRoster [data-roster-member="swordsman-1"] [data-mark="arena"]')).toBeTruthy();
  expect(el('#glRoster [data-roster-member="swordsman-2"] [data-mark="arena"]')).toBeNull();
  // The seat shape, the bench and the deploy buttons are gone, and the word "出場" with them.
  expect(el('#glRoster').querySelectorAll('[data-roster-seat]')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('[data-roster-bench]')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('.roster-toggle')).toHaveLength(0);
  expect(el('#glRoster').querySelectorAll('[data-member]')).toHaveLength(0);
  expect(el('#glRoster').textContent ?? '').not.toContain('出場');
  expect(document.querySelector('#glDeployed')).toBeNull();
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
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
