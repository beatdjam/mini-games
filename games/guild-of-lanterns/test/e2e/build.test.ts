import { beforeAll, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { VIEW_TUNE } from '../../src/data/view.ts';
import { describeAction, describeEnemy } from '../../src/ui/describe.ts';
import type { ActionKind } from '../../src/data/gambits.ts';
import { SAVE_KEY } from '../../src/ui/save.ts';
import {
  bootPage,
  change,
  $build,
  $fight,
  noScroll,
  openGuild,
  openLeagueMatch,
  openTrial,
  resetLeague,
  select,
  selectMember,
  setAllRules,
  setRule,
  setSeed,
  showLeagueMatches,
  leagueMatch,
} from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('the build and fight screens fit one viewport, and the build shows the reach', async () => {
  openLeagueMatch('novice', 1);

  // The build screen fits 1280x800 and the member picked in the seat drawing owns the rules column.
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  selectMember(0);
  expect(el('#glBoard .board-token.ally[data-member-index="0"]').classList.contains('selected')).toBe(true);
  expect(el('#glParty [data-member="0"]').hidden).toBe(false);
  expect(el('#glParty [data-member="1"]').hidden).toBe(true);

  // The board puts one token on each enemy of the row: the grunt and the golem, then the two harpies, numbered.
  const enemyTokens = [...el('#glBoard').querySelectorAll<HTMLElement>('.board-token.enemy')];
  expect(enemyTokens).toHaveLength(4);
  expect(enemyTokens.map(token => token.dataset.enemyName)).toEqual([
    t('enemy.grunt'),
    t('enemy.golem'),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 1 }),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 2 }),
  ]);
  // The arrow follows the picked member's first rule, so set the front swordsman's first rule to the nearest enemy.
  setRule(0, 0, 'nearestEnemy', 'attack');
  // The front swordsman reaches the two front enemies but not the two flying harpies.
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.in-reach')).toHaveLength(2);
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.air-reach')).toHaveLength(2);
  expect(el('#glBoard').querySelectorAll('.reach-mark').length).toBeGreaterThanOrEqual(4);
  // The arrow points at the one enemy the default rule picks: the nearest, the grunt.
  expect(el('#glBoard').querySelectorAll('.board-token.enemy[data-arrow="true"]')).toHaveLength(1);
  expect(el<HTMLElement>('#glBoard .board-token.enemy[data-arrow="true"]').dataset.enemyKind).toBe('grunt');

  // The × on a flying enemy says why a sword cannot reach it.
  el<HTMLElement>('#glBoard .board-token.enemy[data-enemy-kind="harpy"]').click();
  expect(el('#glEnemyHelp').textContent).toContain(t('builder.reach.airReason'));

  // The member in the back reaches all four tokens and still points at the one it aims at.
  setRule(2, 0, 'nearestEnemy', 'attack');
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.in-reach')).toHaveLength(4);
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.air-reach')).toHaveLength(0);
  expect(el('#glBoard').querySelectorAll('.board-token.enemy[data-arrow="true"]')).toHaveLength(1);

  // Picking a member points the arrow by that member's first rule, not by a fixed nearest-enemy default:
  // with "a flying enemy" on the first row, coming back to the member still points at a harpy.
  setRule(2, 0, 'flyingEnemy', 'attack');
  selectMember(0);
  selectMember(2);
  expect(el<HTMLElement>('#glBoard .board-token.enemy[data-arrow="true"]').dataset.enemyKind).toBe('harpy');
  setRule(2, 0, 'nearestEnemy', 'attack');

  // The fight opens from the build; the log fills, and the screen still fits one viewport.
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect($build().hidden).toBe(true);
  expect($fight().hidden).toBe(false);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  // The fight's buttons sit in the shared top band; the empty band above the stage is gone.
  expect(document.querySelector('.fight-top')).toBeNull();
  expect(el('#glTopFightActions').contains(el('#glAgain'))).toBe(true);
  expect(el('#glTopFightActions').contains(el('#glRebuild'))).toBe(true);
  expect(el('#glLog').querySelectorAll('.log-line').length).toBeGreaterThan(0);
  expect(el('#glFightSeats').querySelectorAll('.seat').length).toBeGreaterThan(0);

  // Rebuilding returns to the build screen.
  el<HTMLButtonElement>('#glRebuild').click();
  expect($build().hidden).toBe(false);
  expect($fight().hidden).toBe(true);
});

test('the build board shows an enemy picture and the test run stays clear of the board', async () => {
  openLeagueMatch('novice', 0);

  // Every opponent picture is the art file, drawn without smoothing.
  const art = el<HTMLImageElement>('#glBoard .board-token.enemy img.board-enemy-art');
  expect(art).toBeTruthy();
  await expect.poll(() => art.complete && art.naturalWidth, { timeout: 15000 }).toBe(128);

  el<HTMLButtonElement>('#glTestRun').click();

  // The run's win rate and average time sit under the rules column, not over the board.
  const box = el<HTMLElement>('#glBuildBatchResult');
  expect(box.hidden).toBe(false);
  expect(box.textContent).toContain(t('batch.winRateLabel'));
  expect(box.querySelectorAll('.result-line').length).toBeGreaterThanOrEqual(3);
  const board = el<HTMLElement>('#glBoard').getBoundingClientRect();
  const result = box.getBoundingClientRect();
  const overlaps =
    result.right > board.left && result.left < board.right && result.bottom > board.top && result.top < board.bottom;
  expect(overlaps).toBe(false);
});

test('a test run on a league build shows the averages and the win rate without clearing the match', () => {
  showLeagueMatches('novice');
  const progress = el('.league-matches-head').textContent;
  const won = el('#glLeagueMatches').querySelectorAll('.league-match.won').length;
  leagueMatch(0).click();
  expect(el<HTMLButtonElement>('#glTestRun').hidden).toBe(false);
  expect(el('#glTestRun').textContent).toBe(t('arena.testRun'));

  el<HTMLButtonElement>('#glTestRun').click();

  // The result is still the build screen, with the run count and the share of wins beside the averages on the rows.
  expect($build().hidden).toBe(false);
  const box = el<HTMLElement>('#glBuildBatchResult');
  expect(box.hidden).toBe(false);
  expect(box.textContent).toContain(t('batch.title'));
  expect(box.textContent).toContain(t('batch.runs', { n: VIEW_TUNE.batchRuns }));
  expect(box.textContent).toContain(t('batch.winRateLabel'));
  const hits = [...el('#glParty').querySelectorAll<HTMLElement>('.rule-hits')];
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.some(node => /\d+\.\d/.test(node.textContent ?? ''))).toBe(true);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The test run fights for the numbers only: the cleared count and the won matches do not move.
  showLeagueMatches('novice');
  expect(el('.league-matches-head').textContent).toBe(progress);
  expect(el('#glLeagueMatches').querySelectorAll('.league-match.won').length).toBe(won);
});

test('an enemy token explains its traits and an ally token brings the rules back', () => {
  openTrial();
  change('#glEncounter', 'brute');

  // The brute's token takes the rules column and carries the trait, its own charge and its weak attribute.
  el<HTMLElement>('#glBoard .board-token.enemy[data-enemy-kind="brute"]').click();
  const help = el<HTMLElement>('#glEnemyHelp');
  expect(help.hidden).toBe(false);
  expect(el<HTMLElement>('#glParty').hidden).toBe(true);
  expect(el('#glBoard .board-token.enemy[data-enemy-kind="brute"]').classList.contains('selected')).toBe(true);
  expect(help.textContent).toContain(t('enemy.brute'));
  expect(help.textContent).toContain(t('element.earth'));
  expect(help.textContent).toContain(t('board.count', { n: 1 }));
  for (const line of describeEnemy('brute')) expect(help.textContent).toContain(line);

  // A storm shows its own cast; a plain soldier says it has no special trait.
  change('#glEncounter', 'gale');
  el<HTMLElement>('#glBoard .board-token.enemy[data-enemy-kind="storm"]').click();
  for (const line of describeEnemy('storm')) expect(help.textContent).toContain(line);

  change('#glEncounter', 'field');
  el<HTMLElement>('#glBoard .board-token.enemy[data-enemy-kind="grunt"]').click();
  expect(help.textContent).toContain(t('enemy.noTraits'));

  // Picking an ally puts that member's rules back in the same column.
  selectMember(0);
  expect(help.hidden).toBe(true);
  expect(el<HTMLElement>('#glParty').hidden).toBe(false);
  expect(el('#glBoard .board-token.enemy.selected')).toBeFalsy();
});

test('a real click on a rule word opens its list and keeps it open', async () => {
  openLeagueMatch('novice', 0);
  selectMember(0);
  for (const role of ['when', 'then']) {
    const word = el<HTMLButtonElement>(`#glParty [data-member="0"][data-slot="0"][data-role="${role}-word"]`);
    await userEvent.click(word);
    const part = word.parentElement as HTMLElement;
    const rule = select(`#glParty [data-member="0"][data-slot="0"][data-role="${role}"]`);
    expect(part.classList.contains('open'), `${role} part open`).toBe(true);
    expect(getComputedStyle(rule).display, `${role} select shown`).not.toBe('none');
    expect(document.activeElement, `${role} select focused`).toBe(rule);
    rule.blur();
  }
});

test('the guild match list opens a match on its own build screen', () => {
  resetLeague('novice');
  // the first league opens its three matches inside the guild; a match opens its own build screen
  showLeagueMatches('novice');
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
  expect(el<HTMLElement>('#glLeagueMatches').hidden).toBe(false);
  expect(el('#glLeagueMatches').textContent).toContain(t('guild.leagueHint'));
  expect(el('#glLeagues').querySelectorAll('.league')).toHaveLength(4);
  const matches = el('#glLeagueMatches').querySelectorAll<HTMLButtonElement>('.league-match');
  expect(matches).toHaveLength(3);
  expect(matches[0]!.disabled).toBe(false);
  expect(matches[1]!.disabled).toBe(true);
  expect(matches[2]!.disabled).toBe(true);
  // Each match names its number, the enemy faces, its reward when it has one, and whether it can be fought.
  const firstMatchRow = el('#glLeagueMatches [data-match="0"]');
  expect(firstMatchRow.textContent).toContain(t('arena.match.yard'));
  expect(firstMatchRow.querySelectorAll('.league-match-foe img')).toHaveLength(1);
  expect(firstMatchRow.textContent).toContain(t('arena.open'));
  // This match has no reward, so its row carries no reward line.
  expect(firstMatchRow.querySelector('.league-match-reward')).toBeNull();
  expect(el('#glLeagueMatches [data-match="1"]').textContent).toContain(t('arena.locked'));
  expect(el('#glLeagueMatches [data-match="1"] .league-match-lock-reason').textContent).toBe(
    t('guild.matchLockedReason'),
  );
  // The match still to win wears the thin amber line, and the main button carries its name.
  expect(firstMatchRow.classList.contains('current')).toBe(true);
  expect(el('#glLeagueMatches [data-match-go="0"]').textContent).toBe(
    t('guild.matchGo', { match: t('arena.match.yard') }),
  );
  // The league panel and the match list fit 1280x800 without a scroll.
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="leagues"]'), 'leagues with a match list');
  noScroll(el<HTMLElement>('#glLeagueMatches'), 'match list');
  // "Start over" waits under the list and asks before it wipes the progress.
  el<HTMLButtonElement>('#glArenaReset').click();
  expect(el<HTMLButtonElement>('#glArenaResetYes')).toBeTruthy();
  el<HTMLButtonElement>('#glArenaResetNo').click();
  expect(el<HTMLButtonElement>('#glArenaReset')).toBeTruthy();

  // The main button opens the build screen on that match.
  el<HTMLButtonElement>('#glLeagueMatches [data-match-go="0"]').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(true);
  expect(el('#glLayout').hidden).toBe(false);
  expect($build().hidden).toBe(false);
  expect($fight().hidden).toBe(true);
  expect(el('#glBuildTitle').textContent).toBe(
    t('arena.matchHeading', { league: t('league.novice'), n: 1, name: t('arena.match.yard') }),
  );
  expect(el('#glBackToGuild').textContent).toBe(t('guild.backToLeague'));
  expect(document.querySelector('#glArenaMatches')).toBeNull();
  expect(document.querySelector('#glArenaProgress')).toBeNull();
  // This match has no reward, so the reward line stays out of the build screen.
  expect(el<HTMLElement>('#glArena').hidden).toBe(true);
  expect(el<HTMLElement>('#glArenaReward').hidden).toBe(true);

  // three members go out; the board shows a token for each, and the mage's token carries the two attributes she can cast
  expect(el('#glBoard').querySelectorAll('.board-token.ally')).toHaveLength(3);
  const mageCard = el('#glBoard .board-token.ally[data-member="mage-1"]');
  expect(mageCard.querySelectorAll('.element-mark')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.member')).toHaveLength(3);
  expect(el('#glParty').querySelectorAll('.rule[data-member="0"]')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.rule[data-member="1"]')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.rule[data-member="2"]')).toHaveLength(3);
});

test('the rule rows move with the up and down buttons or a drag, and the order is saved', () => {
  openTrial();
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');
  setRule(0, 1, 'alwaysSelf', 'guard');
  selectMember(0);

  const row = (slot: number): HTMLElement => el<HTMLElement>(`#glParty .rule[data-member="0"][data-slot="${slot}"]`);
  const sentence = (slot: number): string => row(slot).dataset.ruleSentence ?? '';
  const move = (slot: number, role: 'move-up' | 'move-down'): HTMLButtonElement =>
    row(slot).querySelector<HTMLButtonElement>(`[data-role="${role}"]`)!;
  const grip = (slot: number): HTMLElement => row(slot).querySelector<HTMLElement>('[data-role="grip"]')!;

  const first = sentence(0);
  const second = sentence(1);
  expect(first).not.toBe(second);
  const slots = el('#glParty').querySelectorAll('.rule[data-member="0"]').length;

  // The first row cannot go up and the last row cannot go down.
  expect(move(0, 'move-up').disabled).toBe(true);
  expect(move(slots - 1, 'move-down').disabled).toBe(true);

  // The button swaps the two rows, and the save keeps the new order.
  move(1, 'move-up').click();
  expect(sentence(0)).toBe(second);
  expect(sentence(1)).toBe(first);
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
  expect(saved.rules[0][0].when.kind).toBe('alwaysSelf');

  // Leaving the build screen and opening it again keeps the order.
  openGuild();
  openTrial();
  expect(sentence(0)).toBe(second);
  expect(sentence(1)).toBe(first);

  // Dragging the grip down past the next row moves it under that row.
  const drag = grip(0);
  const startY = row(0).getBoundingClientRect().top + row(0).getBoundingClientRect().height / 2;
  const endY = row(1).getBoundingClientRect().top + row(1).getBoundingClientRect().height * 0.75;
  const pointer = (type: string, clientY: number): PointerEvent =>
    new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientY });
  drag.dispatchEvent(pointer('pointerdown', startY));
  drag.dispatchEvent(pointer('pointermove', endY));
  drag.dispatchEvent(pointer('pointerup', endY));
  expect(sentence(0)).toBe(first);
  expect(sentence(1)).toBe(second);

  // A word still opens its picker after the rows have moved.
  expect(grip(0).textContent).toBe('⋮⋮');
  row(0).querySelector<HTMLButtonElement>('[data-role="when-word"]')!.click();
  const picker = select('#glParty [data-member="0"][data-slot="0"][data-role="when"]');
  expect(getComputedStyle(picker).display).not.toBe('none');
});

test('a rule row reads as a sentence and its chips let the player pick again', () => {
  openTrial();
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');

  const row = (): HTMLElement => el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]');
  const word = (role: string): HTMLButtonElement =>
    row().querySelector<HTMLButtonElement>(`[data-role="${role}-word"]`)!;
  const picker = (role: string): HTMLSelectElement =>
    select(`#glParty [data-member="0"][data-slot="0"][data-role="${role}"]`);

  // The row reads as the condition and the action, in the same words as the fired rule's chip.
  expect(word('when').textContent).toBe(picker('when').selectedOptions[0]?.textContent);
  expect(word('then').textContent).toBe(picker('then').selectedOptions[0]?.textContent);
  expect(row().querySelector('.rule-sentence')?.textContent).toContain(t('builder.ruleArrow'));

  // Pressing the condition chip shows its picker in place, and a new choice rewrites the sentence.
  word('when').click();
  expect(getComputedStyle(picker('when')).display).not.toBe('none');
  change('#glParty [data-member="0"][data-slot="0"][data-role="when"]', 'lowestHpEnemy');
  expect(word('when').textContent).toBe(picker('when').selectedOptions[0]?.textContent);
  expect(word('when').textContent).toBe(t('condition.lowestHpEnemy'));

  // The action chip does the same.
  word('then').click();
  expect(getComputedStyle(picker('then')).display).not.toBe('none');
  change('#glParty [data-member="0"][data-slot="0"][data-role="then"]', 'heavyBlow');
  expect(word('then').textContent).toBe(picker('then').selectedOptions[0]?.textContent);
  expect(row().classList.contains('dead')).toBe(false);
});

test('a rule that is never read is marked, and the mark shows the reason', () => {
  openTrial();
  change('#glEncounter', 'field');
  setRule(0, 0, 'alwaysSelf', 'guard');
  setRule(0, 1, 'nearestEnemy', 'attack');

  const deadRow = (): HTMLElement => el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="1"]');
  const mark = (): HTMLButtonElement => deadRow().querySelector<HTMLButtonElement>('[data-role="dead-mark"]')!;
  const reason = (): HTMLElement => deadRow().querySelector<HTMLElement>('[data-role="dead-reason"]')!;

  expect(deadRow().classList.contains('dead')).toBe(true);
  expect(mark().hidden).toBe(false);
  expect(mark().textContent).toBe(t('builder.deadMark'));
  expect(reason().hidden).toBe(true);

  mark().click();
  expect(reason().hidden).toBe(false);
  expect(reason().textContent).toContain(t('builder.deadBlocked', { n: 1 }));
});

test('the chosen member shows its skills, and the action picker groups skills and common actions', () => {
  openLeagueMatch('novice', 0);
  selectMember(0);

  // The member's header names the skills the mastery rank has opened, and keeps the common actions out.
  const head = el('#glMemberHead');
  const chips = [...head.querySelectorAll<HTMLElement>('.build-member-skills [data-skill]')];
  expect(chips.map(chip => chip.dataset.skill)).toEqual(['heavyBlow']);
  for (const chip of chips) {
    expect(chip.textContent).toBe(t(`action.${chip.dataset.skill}`));
    expect(chip.title).toBe(describeAction(chip.dataset.skill as ActionKind));
  }
  for (const common of ['attack', 'guard', 'moveFront', 'moveBack']) {
    expect(head.querySelector(`.build-member-skills [data-skill="${common}"]`)).toBeNull();
  }

  // The action picker splits the same choice into this member's skills and the common actions.
  const picker = select('#glParty [data-member="0"][data-slot="0"][data-role="then"]');
  const groups = [...picker.querySelectorAll('optgroup')];
  expect(groups.map(group => group.label)).toEqual([t('builder.skillGroup'), t('builder.commonGroup')]);
  expect(groups.map(group => [...group.querySelectorAll('option')].map(item => item.value))).toEqual([
    ['heavyBlow'],
    ['attack'],
  ]);
});

test('the rules heading shows only the member name, and the order hint waits in its title', () => {
  openLeagueMatch('novice', 0);
  selectMember(0);

  // The heading is the member's name alone; the order hint no longer takes a line on every member.
  const heading = el<HTMLElement>('#glMemberHead .build-member-heading');
  const name = el('#glMemberHead .build-member-name').textContent ?? '';
  expect(heading.textContent).toBe(t('builder.memberRules', { name }));
  expect(heading.textContent).not.toContain(t('builder.ruleOrder'));
  expect(heading.title).toBe(t('builder.ruleOrder'));
  expect(el('#glMemberHead').querySelector('.build-member-hint')).toBeNull();
});

test('a state tag does not change a card height, and a lone front card stays within half the row', async () => {
  resetLeague('novice');
  openLeagueMatch('novice', 0);
  // Everyone guards, so a state stays on each card while the battle runs.
  for (let member = 0; member < 3; member++) setAllRules(member, 'alwaysSelf', 'guard');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const cards = (): HTMLElement[] => [...el('#glFightSeats').querySelectorAll<HTMLElement>('.seat[data-id]')];
  // The fresh line has one swordsman in front, so the lone front card must stay within half its row.
  const front = el<HTMLElement>('#glFightSeats .seat-row-front');
  expect(front.querySelectorAll('.seat[data-id]')).toHaveLength(1);
  const grid = front.querySelector<HTMLElement>('.seat-grid')!;
  const lone = front.querySelector<HTMLElement>('.seat[data-id]')!;
  expect(lone.getBoundingClientRect().width).toBeLessThanOrEqual(grid.getBoundingClientRect().width / 2 + 1);
  expect(lone.getBoundingClientRect().left).toBeLessThanOrEqual(grid.getBoundingClientRect().left + 1);

  // The heights before the first action stay put once the guard tags arrive.
  const before = new Map(cards().map(card => [card.dataset.id ?? '', card.getBoundingClientRect().height]));
  await expect
    .poll(() => el('#glFightSeats').querySelectorAll('.seat-marks .seat-mark').length, { timeout: 15000 })
    .toBeGreaterThan(0);
  for (const card of cards()) {
    const height = card.getBoundingClientRect().height;
    expect(
      Math.abs(height - (before.get(card.dataset.id ?? '') ?? 0)),
      `height of ${card.dataset.id}`,
    ).toBeLessThanOrEqual(1);
    expect(card.scrollHeight, `scroll of ${card.dataset.id}`).toBeLessThanOrEqual(card.clientHeight);
  }
  el<HTMLButtonElement>('#glRebuild').click();
});
