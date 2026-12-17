import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { ARENA_WIN_TUNE } from '../../src/data/arena.ts';
import { START_TUNE } from '../../src/data/guild.ts';
import { arenaEnemyLevel } from '../../src/logic/growth.ts';
import { MASTERY_TUNE } from '../../src/data/tune.ts';
import {
  bootPage,
  $build,
  $fight,
  leagueMatch,
  noScroll,
  openLeague,
  resetLeague,
  setAllRules,
  setRule,
  setSeed,
  showGuildTab,
  showLeagueMatches,
} from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('the conquest of the novice league brings its member, a seat and the rank skills', async () => {
  // The three novice matches, each with a fixed seed: the last one conquers the league.
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  // The sky match needs one line on the archer to win; the opening plan loses it.
  setRule(1, 0, 'flyingEnemy', 'attack');
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  setRule(1, 0, 'nearestEnemy', 'attack');
  await setSeed(28);
  el<HTMLButtonElement>('#glFight').click();

  // The conquest frames the new member and the seat it opened.
  const reveal = [...el('#glResult').querySelectorAll<HTMLElement>('.arena-reveal')].find(section =>
    (section.textContent ?? '').includes(t('guild.conquest.title')),
  );
  expect(reveal).toBeTruthy();
  expect(reveal!.textContent).toContain(t('member.cleric-1'));
  expect(reveal!.textContent).toContain(t('guild.conquest.seats', { n: 1 }));
  // The conquest puts the stat gain every member got in one line and the skills the new rank opened in one line.
  const unlocks = [...reveal!.querySelectorAll<HTMLElement>('.arena-reveal-line')].map(line => line.textContent ?? '');
  expect(unlocks).toHaveLength(2);
  const skills = unlocks.find(line => line.startsWith(t('guild.conquest.newSkills', { list: '' })));
  expect(skills).toBeTruthy();
  expect(skills).toContain(t('guild.conquest.learned', { name: t('member.swordsman-1'), action: t('action.trip') }));
  expect(skills).toContain(t('guild.conquest.learned', { name: t('member.mage-1'), action: t('action.waterAttack') }));
  expect(unlocks).toContain(
    `${t('guild.conquest.all')}: ${t('guild.conquest.stat', {
      pct: Math.round(MASTERY_TUNE.statPerRank * 100),
    })}`,
  );
  // The frame with the conquest's member, seat and rank opens still fits the fight screen without a scroll.
  noScroll(el('#glResult'), 'conquest result frame');
  const battle = el('#glBattle').getBoundingClientRect();
  const frame = el('#glResult').getBoundingClientRect();
  expect(frame.top).toBeGreaterThanOrEqual(battle.top - 1);
  expect(frame.bottom).toBeLessThanOrEqual(battle.bottom + 1);

  // Open a build of the conquered league and give two members answers their class carries.
  openLeague('novice');
  setRule(0, 0, 'enemyTargetingSelf', 'attack');
  setRule(1, 0, 'healerEnemy', 'attack');
  // The archive shows the members who hold the conditions, and the new cleric brings its own conditions with it.
  showGuildTab('archive');
  const healer = el<HTMLElement>('#glArchive [data-archive-key="condition:healerEnemy"]');
  expect(healer.querySelector('.archive-usage')).toBeNull();
  expect([...healer.querySelectorAll<HTMLImageElement>('.archive-face')].map(face => face.title)).toEqual([
    t('member.archer-1'),
  ]);
  const targeting = el<HTMLElement>('#glArchive [data-archive-key="condition:enemyTargetingSelf"]');
  expect([...targeting.querySelectorAll<HTMLImageElement>('.archive-face')].map(face => face.title)).toEqual([
    t('member.swordsman-1'),
    t('member.swordsman-2'),
  ]);
  const clericCondition = el<HTMLElement>('#glArchive [data-archive-key="condition:allyHpBelow"]');
  expect([...clericCondition.querySelectorAll<HTMLImageElement>('.archive-face')].map(face => face.title)).toEqual([
    t('member.cleric-1'),
  ]);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive after the conquest');

  // The roster lists the new archer too, with no seat layout or deploy buttons.
  showGuildTab('roster');
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(5);
  expect(el('#glRoster [data-roster-member="cleric-1"]')).toBeTruthy();
  expect(el('#glRoster').querySelectorAll('[data-roster-seat]')).toHaveLength(0);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster after the conquest');
});

test('a first win shows the result frame and the next match', async () => {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect($fight().hidden).toBe(false);
  // The member cards use the whole lower band now, with no heading above them.
  expect(document.querySelector('#glFightSeatsHead')).toBeNull();
  expect(el('#glResult').hidden).toBe(false);
  const result = el('#glResult').textContent ?? '';
  expect(result).toContain(t('result.win'));
  expect(result).toContain(t('arena.match.yard'));
  const moneyAfter = START_TUNE.money + arenaEnemyLevel(0) * ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel;
  expect(el('#glResult [data-result-progress="money"]').textContent).toBe(
    t('result.moneyChange', { before: START_TUNE.money, after: moneyAfter }),
  );
  expect(el('#glResult [data-result-progress="goal"]').textContent).toBe(
    t('result.goalLeagueMove', { league: t('league.novice'), before: 3, after: 2 }),
  );
  // This win brings no part, so the frame carries no new-part section.
  expect(el('#glResult').querySelectorAll('.arena-reveal-name')).toHaveLength(0);

  // Each band on a member card carries its short name, and HP, MP and spirit show their numbers beside the bar.
  const bars = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.seat[data-id] .seat-bar')];
  expect(bars.length).toBeGreaterThan(0);
  const barNames = bars.map(bar => bar.querySelector('.seat-bar-name')?.textContent ?? '');
  expect(barNames).toContain(t('battle.hpLabel'));
  expect(barNames).toContain(t('battle.mpLabel'));
  expect(barNames).toContain(t('battle.spiritLabel'));
  for (const bar of bars) {
    expect(bar.querySelector('.seat-bar-value')?.textContent).toMatch(/^\d+ \/ \d+$/);
  }
  expect(el('#glFightSeats .fight-action-label').textContent).toBe(t('battle.actionUntil'));

  // the guild's list marks the win and opens the next match
  showLeagueMatches('novice');
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
  const after = el('#glLeagueMatches').querySelectorAll<HTMLButtonElement>('.league-match');
  expect(after[0]!.classList.contains('won')).toBe(true);
  expect(after[1]!.disabled).toBe(false);
  expect(after[2]!.disabled).toBe(true);

  // The archer's flying answer is in the archive from the start, with no NEW mark from this win.
  showGuildTab('archive');
  expect(el('#glArchive').textContent).toContain(t('condition.flyingEnemy'));
  expect(el('#glArchive').textContent).not.toContain(t('builder.new'));
});

test('the battle result leads on to the next match, a rebuild, or the guild', async () => {
  // Start from a fresh arena so the first match is the one to fight.
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();

  // A win names the next match, and the main button opens its build screen.
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(el('#glResult').textContent).toContain(t('arena.nextMatch', { match: t('arena.match.sky') }));
  expect(el<HTMLElement>('#glNext').hidden).toBe(false);
  expect(el<HTMLButtonElement>('#glNext').classList.contains('primary')).toBe(true);
  expect(el<HTMLButtonElement>('#glRebuild').hidden).toBe(true);
  // The frame sits in the middle of the fight screen, inside it, and only one button is the main one.
  const frame = el('#glResult').getBoundingClientRect();
  const battle = el('#glBattle').getBoundingClientRect();
  expect(Math.abs((frame.left + frame.right) / 2 - (battle.left + battle.right) / 2)).toBeLessThan(2);
  expect(Math.abs((frame.top + frame.bottom) / 2 - (battle.top + battle.bottom) / 2)).toBeLessThan(2);
  expect(frame.top).toBeGreaterThanOrEqual(battle.top - 1);
  expect(frame.bottom).toBeLessThanOrEqual(battle.bottom + 1);
  expect(el('#glResult').querySelectorAll('.result-actions .primary')).toHaveLength(1);
  noScroll(el('#glResult'), 'result frame');

  // The frame closes to show the stage and the log, and the small button opens the same frame again.
  el<HTMLButtonElement>('#glResult .result-close').click();
  expect(el<HTMLElement>('#glResult').hidden).toBe(true);
  expect(el<HTMLButtonElement>('#glResultReopen').hidden).toBe(false);
  el<HTMLButtonElement>('#glResultReopen').click();
  expect(el<HTMLElement>('#glResult').hidden).toBe(false);

  // "Again" replays the match just fought, so the next match in the result stays the same.
  el<HTMLButtonElement>('#glAgain').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(el('#glResult').textContent).toContain(t('arena.nextMatch', { match: t('arena.match.sky') }));

  el<HTMLButtonElement>('#glNext').click();
  expect($build().hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.sky'));
  expect(document.querySelector('#glArenaMatches')).toBeNull();

  // A match not won (a loss, or a draw at the time limit) makes "Rebuild" the main button and leaves the next match
  // out. A party that only guards cannot win; with the members at their own levels it may hold out to a draw.
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  for (let member = 0; member < 3; member++) setAllRules(member, 'alwaysSelf', 'guard');
  await setSeed(0);
  el<HTMLButtonElement>('#glFight').click();
  expect([t('result.lose'), t('result.draw')]).toContain(el('#glResult .result-headline').textContent);
  expect(el<HTMLElement>('#glRebuild').hidden).toBe(false);
  expect(el<HTMLButtonElement>('#glRebuild').classList.contains('primary')).toBe(true);
  expect(el<HTMLButtonElement>('#glNext').hidden).toBe(true);
  expect(el<HTMLButtonElement>('#glAgain').classList.contains('primary')).toBe(false);
  expect(el('#glResult').querySelectorAll('.result-actions .primary')).toHaveLength(1);

  el<HTMLButtonElement>('#glRebuild').click();
  expect($build().hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.yard'));
  expect(document.querySelector('#glArenaMatches')).toBeNull();
});

test('the result frame of a win fits and closes on the first click', async () => {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The frame shows the facts and the buttons and fits without a scroll.
  const box = el<HTMLElement>('#glResult');
  expect(box.hidden).toBe(false);
  expect(box.textContent).not.toContain(t('arena.reveal.title'));
  noScroll(box, 'result frame');
  const frame = box.getBoundingClientRect();
  const battle = el('#glBattle').getBoundingClientRect();
  expect(frame.top).toBeGreaterThanOrEqual(battle.top - 1);
  expect(frame.bottom).toBeLessThanOrEqual(battle.bottom + 1);
  const actions = box.querySelector<HTMLElement>('.result-actions');
  expect(actions).not.toBeNull();
  expect(actions!.getBoundingClientRect().bottom).toBeLessThanOrEqual(frame.bottom + 1);

  // The frame's own "Close" is on top of the frame and shuts it on the first press.
  const close = el<HTMLButtonElement>('#glResult .result-close');
  const closeRect = close.getBoundingClientRect();
  const hit = document.elementFromPoint(closeRect.left + closeRect.width / 2, closeRect.top + closeRect.height / 2);
  expect(hit === close || close.contains(hit)).toBe(true);
  close.click();
  expect(box.hidden).toBe(true);
});
