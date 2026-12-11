import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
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

test('the conquest of the novice league brings its member, a seat and two parts to choose', async () => {
  // The three novice matches, each with a fixed seed: the last one conquers the league.
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  await setSeed(58);
  el<HTMLButtonElement>('#glFight').click();

  // The conquest frames the new member, the seat it opened and three candidates; two can be taken at once.
  const reveal = [...el('#glResult').querySelectorAll<HTMLElement>('.arena-reveal')].find(section =>
    (section.textContent ?? '').includes(t('guild.conquest.title')),
  );
  expect(reveal).toBeTruthy();
  expect(reveal!.textContent).toContain(t('member.cleric-1'));
  expect(reveal!.textContent).toContain(t('guild.conquest.seats', { n: 1 }));
  const candidates = reveal!.querySelectorAll<HTMLButtonElement>('[data-reward-key]');
  expect(candidates).toHaveLength(3);
  // The conquest names each skill the new rank opened and the stat gain every member got, one short line each.
  const unlocks = [...reveal!.querySelectorAll<HTMLElement>('.arena-reveal-line')].map(line => line.textContent ?? '');
  expect(unlocks).toContain(`${t('member.swordsman-1')}: ${t('action.trip')}`);
  expect(unlocks).toContain(`${t('member.mage-1')}: ${t('action.waterAttack')}`);
  expect(unlocks).toContain(
    `${t('guild.conquest.all')}: ${t('guild.conquest.stat', {
      pct: Math.round(MASTERY_TUNE.statPerRank * 100),
    })}`,
  );
  // The frame with the conquest's member, candidates, parts and rank opens still fits the fight screen without a
  // scroll.
  noScroll(el('#glResult'), 'conquest result frame');
  const battle = el('#glBattle').getBoundingClientRect();
  const frame = el('#glResult').getBoundingClientRect();
  expect(frame.top).toBeGreaterThanOrEqual(battle.top - 1);
  expect(frame.bottom).toBeLessThanOrEqual(battle.bottom + 1);
  expect(reveal!.querySelector<HTMLButtonElement>('[data-reward-take]')?.disabled).toBe(true);
  candidates[0]!.click();
  candidates[1]!.click();
  const picked = [candidates[0]!.dataset.rewardKey ?? '', candidates[1]!.dataset.rewardKey ?? ''];
  const take = reveal!.querySelector<HTMLButtonElement>('[data-reward-take]');
  expect(take?.disabled).toBe(false);
  take!.click();

  // Open a build of the conquered league and give two members the healing answer the archive should name.
  openLeague('novice');
  setRule(0, 0, 'healerEnemy', 'attack');
  setRule(1, 0, 'healerEnemy', 'attack');
  // The roster's first-line summary repeats the builder row's words.
  const firstLine = el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]').dataset.ruleSentence ?? '';
  expect(firstLine).not.toBe('');
  showGuildTab('roster');
  expect(el('#glRoster [data-roster-member="swordsman-1"] .roster-rule').textContent).toBe(firstLine);

  // Every taken part lands in the archive, and the rows just built leave their mark on it.
  showGuildTab('archive');
  const archiveAfter = el('#glArchive').textContent ?? '';
  for (const key of picked) {
    const [kind, value] = key.split(':');
    expect(archiveAfter).toContain(t(`${kind}.${value}`));
  }
  const healer = el<HTMLElement>('#glArchive [data-archive-key="condition:healerEnemy"]');
  expect(healer.textContent).toContain(t('guild.archive.usedBy', { name: t('member.swordsman-1'), n: 1 }));
  expect(healer.textContent).toContain(t('guild.archive.usedBy', { name: t('member.archer-1'), n: 1 }));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive after the conquest');
  expect(el<HTMLElement>('#glPendingReward').hidden).toBe(true);

  // The seat opened by the conquest lets the fourth member go out with the new archer.
  showGuildTab('roster');
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 3, max: 4 }));
  const fourth = el<HTMLButtonElement>('#glRoster [data-member="swordsman-2"]');
  expect(fourth.disabled).toBe(false);
  fourth.click();
  expect(el('#glDeployed').textContent).toBe(t('guild.deployedCount', { n: 4, max: 4 }));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster after the conquest');
});

test('a first win shows the result frame, the new part and the next match', async () => {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect($fight().hidden).toBe(false);
  const seatsHead = el<HTMLElement>('#glFightSeatsHead');
  expect(seatsHead.textContent).toBe(t('battle.actionHead'));
  expect(seatsHead.title).toBe(t('battle.actionHint'));
  expect(el('#glBattle').textContent).not.toContain(t('battle.actionHint'));
  expect(el('#glResult').hidden).toBe(false);
  const result = el('#glResult').textContent ?? '';
  expect(result).toContain(t('result.win'));
  expect(result).toContain(t('arena.match.yard'));
  // The parts section names the new part once; the old "Reward: ..." line does not repeat it.
  const partNames = [...el('#glResult').querySelectorAll('.arena-reveal-name')].filter(name =>
    (name.textContent ?? '').includes(t('condition.flyingEnemy')),
  );
  expect(partNames).toHaveLength(1);
  expect(result).toContain(t('condition.flyingEnemy'));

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

  // the new part is in the guild's archive with its NEW mark
  showGuildTab('archive');
  expect(el('#glArchive').textContent).toContain(t('condition.flyingEnemy'));
  expect(el('#glArchive').textContent).toContain(t('builder.new'));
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

  // A loss makes "Rebuild" the main button and leaves the next match out.
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  for (let member = 0; member < 3; member++) setAllRules(member, 'alwaysSelf', 'guard');
  await setSeed(0);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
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

test('the result frame of a win fits all its parts and closes on the first click', async () => {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The first win brings a part, so the frame shows the part cards as well as the facts and the buttons.
  const box = el<HTMLElement>('#glResult');
  expect(box.hidden).toBe(false);
  expect(box.textContent).toContain(t('arena.reveal.title'));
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
