import { beforeAll, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
// loads the language files and starts the page, as the real page does
import '../../src/main.ts';
import { describeAction, describeCondition, describeEnemy } from '../../src/ui/describe.ts';
import { backdropImage, backdropReady, backdropSourceUrl, buildBackground } from '../../src/ui/field.ts';
import { foeImage } from '../../src/ui/monsters.ts';
import { memberFaceImage } from '../../src/ui/members.ts';
import { STAGE_VIEW, VIEW_TUNE } from '../../src/data/view.ts';
import { SAVE_KEY } from '../../src/ui/save.ts';
import type { EnemyKind } from '../../src/data/types.ts';

beforeAll(async () => {
  await page.viewport(1280, 800);
});

const select = (selector: string): HTMLSelectElement => el<HTMLSelectElement>(selector);

function change(selector: string, value: string): void {
  const element = select(selector);
  element.value = value;
  element.dispatchEvent(new Event('change'));
}

function $guild(): HTMLElement {
  return el<HTMLElement>('#glGuild');
}

function $build(): HTMLElement {
  return el<HTMLElement>('#glBuild');
}

function $fight(): HTMLElement {
  return el<HTMLElement>('#glBattle');
}

function openGuild(): void {
  if ($guild().hidden) el<HTMLButtonElement>('#glBackToGuild').click();
}

function showGuildTab(tab: 'leagues' | 'roster' | 'archive'): void {
  openGuild();
  el<HTMLButtonElement>(`#glGuildTabs [data-guild-tab="${tab}"]`).click();
}

function showLeagueMatches(id: string): void {
  showGuildTab('leagues');
  el<HTMLButtonElement>(`#glLeagues [data-league="${id}"]`).click();
}

function leagueMatch(index: number): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glLeagueMatches [data-match="${index}"]`);
}

// The league card opens its match list; the first match still to win opens the build screen.
function openLeague(id: string): void {
  showLeagueMatches(id);
  const list = el('#glLeagueMatches');
  const match =
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled]):not(.won)') ??
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled])');
  if (!match) throw new Error(`no open match in ${id}`);
  match.click();
}

function openLeagueMatch(id: string, index: number): void {
  showLeagueMatches(id);
  leagueMatch(index).click();
}

function resetLeague(id: string): void {
  showLeagueMatches(id);
  el<HTMLButtonElement>('#glArenaReset').click();
  el<HTMLButtonElement>('#glArenaResetYes').click();
}

function openTrial(): void {
  openGuild();
  el<HTMLButtonElement>('#glTrialSingle').click();
}

function selectMember(index: number): void {
  el<HTMLElement>(`#glBoard .board-token.ally[data-member-index="${index}"]`).click();
}

function setRule(member: number, slot: number, when: string, then: string): void {
  selectMember(member);
  change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, when);
  change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, then);
}

// The seed changes every fight, so a match that is only likely to be won still gets there.
function fightUntilWin(tries = 30): void {
  for (let i = 0; i < tries; i++) {
    if (!$fight().hidden) el<HTMLButtonElement>('#glRebuild').click();
    el<HTMLButtonElement>('#glFight').click();
    const result = el('#glResult').textContent ?? '';
    if (result.includes(t('result.win'))) return;
  }
  throw new Error('the match did not end in a win');
}

function noScroll(node: HTMLElement, name: string): void {
  expect(node.scrollHeight, `${name} scrollHeight`).toBeLessThanOrEqual(node.clientHeight);
  expect(node.scrollWidth, `${name} scrollWidth`).toBeLessThanOrEqual(node.clientWidth);
}

interface StageRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// The stage writes the rectangle of an enemy's picture and name plate in the stage's own pixels.
function stageRect(node: HTMLElement, part: 'art' | 'plate'): StageRect {
  const left = Number(node.dataset[`${part}Left`]);
  const top = Number(node.dataset[`${part}Top`]);
  const width = Number(node.dataset[`${part}Width`]);
  const height = Number(node.dataset[`${part}Height`]);
  return { left, top, right: left + width, bottom: top + height };
}

function rectsOverlap(a: StageRect, b: StageRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// How many different colours a row of a canvas holds. A band filled with one colour answers 1.
function rowColorCount(canvas: HTMLCanvasElement, y: number): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  const row = ctx.getImageData(0, y, canvas.width, 1).data;
  const colors = new Set<string>();
  for (let x = 0; x < canvas.width; x++) {
    const i = x * 4;
    colors.add(`${row[i]},${row[i + 1]},${row[i + 2]}`);
  }
  return colors.size;
}

test('the guild opens, picks the three who go out, and wins the first league match', () => {
  expect($guild().hidden).toBe(false);
  expect(el('#glLayout').hidden).toBe(true);

  // The guild carries one line of how-to-play under the match list, not a separate panel above the leagues.
  expect(document.querySelector('#glIntro')).toBeNull();

  // four leagues: the first opens now, the rest wait
  const leagues = el('#glLeagues').querySelectorAll<HTMLButtonElement>('.league');
  expect(leagues).toHaveLength(4);
  expect(leagues[0]!.disabled).toBe(false);
  expect(leagues[1]!.disabled).toBe(true);
  expect(el('#glLeagues').querySelectorAll('.league.locked')).toHaveLength(3);
  // A league's card lays its own battlefield across the top: the open league bright, a locked one grey but still shown.
  const noviceArt = el<HTMLImageElement>('#glLeagues [data-league="novice"] .league-art img');
  expect(noviceArt.getAttribute('src')).toBe(backdropSourceUrl('yard'));
  const hordeArt = el<HTMLImageElement>('#glLeagues [data-league="horde"] .league-art img');
  expect(hordeArt.getAttribute('src')).toBe(backdropSourceUrl('forest'));
  expect(el('#glLeagues [data-league="horde"] .league-mark').textContent).toBe(t('guild.locked'));
  expect(el('#glLeagues [data-league="novice"] .league-mark').textContent).toBe(t('guild.open'));

  // The open league's card shows the faces of the enemy kinds its matches bring, in the arena's order.
  const noviceFoes = [...el('#glLeagues [data-league="novice"]').querySelectorAll<HTMLImageElement>('.league-foe img')];
  expect(noviceFoes.map(image => image.src)).toEqual(
    (['grunt', 'golem', 'harpy', 'shaman'] as EnemyKind[]).map(kind => foeImage(kind).src),
  );
  // A locked league's card keeps its own kinds as dark shapes.
  expect(el('#glLeagues [data-league="horde"]').querySelectorAll('.league-foe img')).toHaveLength(5);
  // The four cards reach the screen's lower half and still fit 1280x800 without a scroll.
  expect(el('#glLeagues').getBoundingClientRect().bottom).toBeGreaterThan(800 / 2);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // the roster starts with the four: two swordsmen, an archer and a mage. Only three seats are open, and the fourth
  // member waits on the bench.
  showGuildTab('roster');
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(4);
  expect(el('#glRoster').querySelectorAll('.roster-mastery')).toHaveLength(4);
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
  expect(el('#glRoster .roster-mastery').textContent).toContain(t('guild.masteryCap', { rank: 1 }));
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

  // the archive starts with the two selectors, two actions and two rule slots
  showGuildTab('archive');
  const archive = el('#glArchive').textContent ?? '';
  expect(archive).toContain(t('condition.nearestEnemy'));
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
  // A part no member uses is faint, and a part still to come keeps its lock and names where it comes from.
  expect(el<HTMLElement>('#glArchive [data-archive-key="action:guard"]').classList.contains('unused')).toBe(true);
  const lockedPart = el<HTMLElement>('#glArchive [data-archive-key="condition:flyingEnemy"]');
  expect(lockedPart.classList.contains('locked')).toBe(true);
  expect(lockedPart.textContent).toContain(
    t('guild.archive.source', { league: t('league.novice'), match: t('arena.match.yard') }),
  );
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive');

  // the first league opens its three matches inside the guild; a match opens its own build screen
  showLeagueMatches('novice');
  expect($guild().hidden).toBe(false);
  expect(el<HTMLElement>('#glLeagueMatches').hidden).toBe(false);
  expect(el('#glLeagueMatches').textContent).toContain(t('guild.leagueHint'));
  expect(el('#glLeagues').querySelectorAll('.league')).toHaveLength(4);
  const matches = el('#glLeagueMatches').querySelectorAll<HTMLButtonElement>('.league-match');
  expect(matches).toHaveLength(3);
  expect(matches[0]!.disabled).toBe(false);
  expect(matches[1]!.disabled).toBe(true);
  expect(matches[2]!.disabled).toBe(true);
  // Each match names its number, the enemy faces, its reward and whether it can be fought.
  const firstMatchRow = el('#glLeagueMatches [data-match="0"]');
  expect(firstMatchRow.textContent).toContain(t('arena.match.yard'));
  expect(firstMatchRow.querySelectorAll('.league-match-foe img')).toHaveLength(1);
  expect(firstMatchRow.textContent).toContain(t('arena.open'));
  expect(firstMatchRow.textContent).toContain(t('condition.flyingEnemy'));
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
  expect($guild().hidden).toBe(true);
  expect(el('#glLayout').hidden).toBe(false);
  expect($build().hidden).toBe(false);
  expect($fight().hidden).toBe(true);
  expect(el('#glBuildTitle').textContent).toBe(
    t('arena.matchHeading', { league: t('league.novice'), n: 1, name: t('arena.match.yard') }),
  );
  expect(el('#glBackToGuild').textContent).toBe(t('guild.backToLeague'));
  expect(document.querySelector('#glArenaMatches')).toBeNull();
  expect(document.querySelector('#glArenaProgress')).toBeNull();
  expect(el<HTMLElement>('#glArena').hidden).toBe(false);
  expect(el('#glArenaReward').textContent).toContain(t('condition.flyingEnemy'));

  // three members go out; the board shows a token for each, and the mage's token carries the two attributes she can cast
  expect(el('#glBoard').querySelectorAll('.board-token.ally')).toHaveLength(3);
  const mageCard = el('#glBoard .board-token.ally[data-member="mage-1"]');
  expect(mageCard.querySelectorAll('.element-mark')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.member')).toHaveLength(3);
  expect(el('#glParty').querySelectorAll('.rule[data-member="0"]')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.rule[data-member="1"]')).toHaveLength(2);
  expect(el('#glParty').querySelectorAll('.rule[data-member="2"]')).toHaveLength(3);

  // win the first match at once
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
  expect($guild().hidden).toBe(false);
  const after = el('#glLeagueMatches').querySelectorAll<HTMLButtonElement>('.league-match');
  expect(after[0]!.classList.contains('won')).toBe(true);
  expect(after[1]!.disabled).toBe(false);
  expect(after[2]!.disabled).toBe(true);

  // the new part is in the guild's archive with its NEW mark
  showGuildTab('archive');
  expect(el('#glArchive').textContent).toContain(t('condition.flyingEnemy'));
  expect(el('#glArchive').textContent).toContain(t('builder.new'));

  // Win the rest of the novice league with answers the first wins brought, then pick two of the three candidates.
  openLeague('novice');
  setRule(0, 0, 'selfHpBelow', 'guard');
  setRule(0, 1, 'nearestEnemy', 'attack');
  setRule(1, 0, 'flyingEnemy', 'attack');
  setRule(1, 1, 'selfHpBelow', 'guard');
  setRule(2, 0, 'flyingEnemy', 'attack');
  setRule(2, 1, 'selfHpBelow', 'guard');
  // The roster's first-line summary repeats the builder row's words.
  const firstLine = el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]').dataset.ruleSentence ?? '';
  expect(firstLine).not.toBe('');
  showGuildTab('roster');
  expect(el('#glRoster [data-roster-member="swordsman-1"] .roster-rule').textContent).toBe(firstLine);
  openLeague('novice');
  fightUntilWin();

  setRule(0, 0, 'healerEnemy', 'attack');
  setRule(0, 1, 'selfHpBelow', 'guard');
  setRule(1, 0, 'healerEnemy', 'attack');
  setRule(1, 1, 'flyingEnemy', 'attack');
  setRule(2, 0, 'healerEnemy', 'attack');
  setRule(2, 1, 'flyingEnemy', 'attack');
  fightUntilWin();

  // The conquest frames the new member, the seat it opened and three candidates; two can be taken at once.
  const reveal = [...el('#glResult').querySelectorAll<HTMLElement>('.arena-reveal')].find(section =>
    (section.textContent ?? '').includes(t('guild.conquest.title')),
  );
  expect(reveal).toBeTruthy();
  expect(reveal!.textContent).toContain(t('member.cleric-1'));
  expect(reveal!.textContent).toContain(t('guild.conquest.seats', { n: 1 }));
  const candidates = reveal!.querySelectorAll<HTMLButtonElement>('[data-reward-key]');
  expect(candidates).toHaveLength(3);
  // The frame with the conquest's member, candidates, parts and mastery still fits the fight screen without a scroll.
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

  showGuildTab('archive');
  const archiveAfter = el('#glArchive').textContent ?? '';
  for (const key of picked) {
    const [kind, value] = key.split(':');
    expect(archiveAfter).toContain(t(`${kind}.${value}`));
  }
  // The rows just built leave their mark: every member that reads the healing check on its first line shows there.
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

test('the trial one battle and the dive still work', async () => {
  openTrial();
  expect($guild().hidden).toBe(true);
  expect($build().hidden).toBe(false);
  expect(select('#glDungeon').value).toBe('single');

  // the gale encounter shows the wind element on its enemies, and the elements preset offers the mage skills
  change('#glEncounter', 'gale');
  expect(el('#glBoard').querySelectorAll('.enemy-element.wind').length).toBeGreaterThan(0);
  expect(el('#glBoard .element-note.weak-to').textContent).toContain(t('element.fire'));
  select('#glPreset').value = 'elements';
  el<HTMLButtonElement>('#glLoadPreset').click();
  selectMember(3);
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="when"]').value).toBe('enemyWeakTo');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="value"]').value).toBe('fire');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="then"]').value).toBe('fireAttack');
  // The explanation of a row appears in the one line under the rules column when the row is picked.
  el('#glParty .rule[data-member="3"][data-slot="0"]').click();
  const help = el('#glRuleHelp');
  expect(help.hidden).toBe(false);
  expect(help.textContent).toContain(describeCondition({ kind: 'enemyWeakTo', element: 'fire' }));
  expect(help.textContent).toContain(describeAction('fireAttack'));

  // play at 4x: the member cards show four allies and the field shows the enemies before the first action
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(0);
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]').length).toBeGreaterThan(0);
  await expect.poll(() => document.querySelectorAll('.float-num').length, { timeout: 15000 }).toBeGreaterThan(0);
  await expect
    .poll(() => document.querySelectorAll('#glParty .rule.flash').length, { timeout: 15000 })
    .toBeGreaterThan(0);
  await expect
    .poll(() => document.querySelectorAll('.fx-shot.element-fire').length, { timeout: 15000 })
    .toBeGreaterThan(0);

  // one battle with the result at once
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  expect(el('#glResult').hidden).toBe(false);
  expect(el('#glParty').querySelectorAll('.rule-hits')).toHaveLength(12);

  // the dive: turn back after floor 1, at level 5 with the focus preset
  el<HTMLButtonElement>('#glRebuild').click();
  change('#glDungeon', 'forest');
  expect(el('#glEncounterRow').hidden).toBe(true);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(5);
  expect(select('#glRetreat [data-role="when"]')).toBeTruthy();
  change('#glLevel', '5');
  select('#glPreset').value = 'focus';
  el<HTMLButtonElement>('#glLoadPreset').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glDiveResult').hidden).toBe(false);
  expect(el('#glRetreat .rule').classList.contains('hit')).toBe(true);
  const dive = el('#glDiveResult').textContent ?? '';
  expect(dive).toContain(t('dive.end.return'));
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(el('#glDiveStatus').textContent).toContain(t('dive.held'));

  // a hundred dives give the three endings and the distribution
  el<HTMLButtonElement>('#glBatch').click();
  expect(el('#glBatchResult').hidden).toBe(false);
  expect(el('#glBatchResult').querySelectorAll('.dive-dist')).toHaveLength(6);
});

test('the chosen seats put the members in the same seats on the field', () => {
  // The next open league match fights with the chosen seats, and the member cards keep those seats.
  openLeagueMatch('horde', 3);
  expect(el('#glBoard .board-token.ally[data-seat="4"][data-member="archer-1"]')).toBeTruthy();
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(0);
  expect(el('#glFightSeats .seat[data-seat="4"][data-id^="archer"]')).toBeTruthy();
});

test('an interrupting shot stops a cast and shows the mark', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'gale');
  change('#glLevel', '5');
  selectMember(2);
  change('#glParty [data-member="2"][data-slot="0"][data-role="when"]', 'castingEnemy');
  change('#glParty [data-member="2"][data-slot="0"][data-role="then"]', 'interruptShot');

  // The seed changes every fight, and not every seed has a cast for the shot to stop. Find a seed that does at the
  // instant speed (the log shows the interrupt at once), then replay that same seed at 4x to see the mark.
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  let found = false;
  for (let i = 0; i < 10 && !found; i++) {
    if (!$fight().hidden) el<HTMLButtonElement>('#glRebuild').click();
    el<HTMLButtonElement>('#glFight').click();
    found = el('#glLog').querySelectorAll('.log-interrupt').length > 0;
  }
  expect(found, 'a seed with an interrupt within 10 fights').toBe(true);

  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glAgain').click();
  await expect
    .poll(() => document.querySelectorAll('.effect-mark.interrupt').length, { timeout: 30000 })
    .toBeGreaterThan(0);
});

test('an acted plan chip lights and counts up from zero', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');

  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The chip reads in the builder's own words: the chosen condition and action in that row.
  const when = select('#glParty [data-member="0"][data-slot="0"][data-role="when"]').selectedOptions[0]?.textContent;
  const then = select('#glParty [data-member="0"][data-slot="0"][data-role="then"]').selectedOptions[0]?.textContent;
  const expected = `${when ?? ''} ${t('builder.ruleArrow')} ${then ?? ''}`;
  const chip = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#glFightSeats .fight-chip[data-member="0"][data-slot="0"]');
  expect(chip()?.querySelector('.fight-chip-text')?.textContent).toBe(expected);

  // A fresh battle starts every row at zero and dim.
  expect(chip()?.dataset.count).toBe('0');
  expect(chip()?.classList.contains('gl-chip-zero')).toBe(true);

  // When the member moves, its chip lights and the count goes up.
  await expect.poll(() => chip()?.classList.contains('gl-chip-run'), { timeout: 15000 }).toBe(true);
  await expect.poll(() => Number(chip()?.dataset.count ?? 0), { timeout: 15000 }).toBeGreaterThan(0);
  expect(chip()?.classList.contains('gl-chip-zero')).toBe(false);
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

test('the build and fight screens fit one viewport, and the build shows the reach', () => {
  openLeagueMatch('novice', 1);

  // The build screen fits 1280x800 and the member picked in the seat drawing owns the rules column.
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  selectMember(0);
  expect(el('#glBoard .board-token.ally[data-member-index="0"]').classList.contains('selected')).toBe(true);
  expect(el('#glParty [data-member="0"]').hidden).toBe(false);
  expect(el('#glParty [data-member="1"]').hidden).toBe(true);

  // The board puts one token on each enemy of the row: the golem and two harpies, the harpies numbered.
  const enemyTokens = [...el('#glBoard').querySelectorAll<HTMLElement>('.board-token.enemy')];
  expect(enemyTokens).toHaveLength(3);
  expect(enemyTokens.map(token => token.dataset.enemyName)).toEqual([
    t('enemy.golem'),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 1 }),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 2 }),
  ]);
  // The arrow follows the picked member's first rule, so set the front swordsman's first rule to the nearest enemy.
  setRule(0, 0, 'nearestEnemy', 'attack');
  // The front swordsman reaches the golem but not the two flying harpies.
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.in-reach')).toHaveLength(1);
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.air-reach')).toHaveLength(2);
  expect(el('#glBoard').querySelectorAll('.reach-mark').length).toBeGreaterThanOrEqual(3);
  // The arrow points at the one enemy the default rule picks: the nearest, the golem.
  expect(el('#glBoard').querySelectorAll('.board-token.enemy[data-arrow="true"]')).toHaveLength(1);
  expect(el<HTMLElement>('#glBoard .board-token.enemy[data-arrow="true"]').dataset.enemyKind).toBe('golem');

  // The × on a flying enemy says why a sword cannot reach it.
  el<HTMLElement>('#glBoard .board-token.enemy[data-enemy-kind="harpy"]').click();
  expect(el('#glEnemyHelp').textContent).toContain(t('builder.reach.airReason'));

  // The member in the back reaches all three tokens and still points at the one it aims at.
  setRule(2, 0, 'nearestEnemy', 'attack');
  expect(el('#glBoard').querySelectorAll('.board-token.enemy.in-reach')).toHaveLength(3);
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

test('the fight shows the ready pictures of the enemies on the stage', async () => {
  openLeagueMatch('novice', 1);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const kinds = [...el('#glStage').querySelectorAll<HTMLElement>('.field-unit[data-side="enemy"]')].map(
    node => node.dataset.kind,
  );
  expect(kinds.length).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        kinds.every(kind => {
          if (!kind) return false;
          const image = foeImage(kind as EnemyKind);
          return image.complete && image.naturalWidth === 128;
        }),
      { timeout: 15000 },
    )
    .toBe(true);
});

test('the fight loads the picture of its battlefield backdrop', async () => {
  openLeagueMatch('novice', 1);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  expect(stage.dataset.backdrop).toBe('highland');
  await expect
    .poll(() => (backdropReady('highland') ? backdropImage('highland').naturalWidth : 0), { timeout: 15000 })
    .toBe(416);
});

test('the battlefield picture covers the stage from edge to edge', async () => {
  openLeagueMatch('novice', 1);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  await expect.poll(() => backdropReady('highland'), { timeout: 15000 }).toBe(true);
  // The stage draws this same picture at its own size. At 1280x800 the stage is taller than the picture's shape, so
  // fitting its width used to leave a sky-coloured strip on top and a ground-coloured one below.
  const drawn = buildBackground('highland', stage.clientWidth, stage.clientHeight, 1);
  expect(rowColorCount(drawn, 0)).toBeGreaterThan(1);
  expect(rowColorCount(drawn, drawn.height - 1)).toBeGreaterThan(1);
});

test('a member moves to an empty seat or swaps with another member', () => {
  openLeagueMatch('horde', 3);
  // Pick the archer and put her on the empty front seat 3.
  el<HTMLElement>('#glBoard .board-token.ally[data-member="archer-1"]').click();
  el<HTMLElement>('#glBoard .board-cell.empty[data-seat="3"]').click();
  expect(el('#glBoard .board-token.ally[data-seat="3"][data-member="archer-1"]')).toBeTruthy();
  expect(el('#glBoard .board-token.ally[data-seat="4"][data-member="archer-1"]')).toBeFalsy();

  // Pick the mage and swap her with the swordsman on seat 2.
  el<HTMLElement>('#glBoard .board-token.ally[data-member="mage-1"]').click();
  el<HTMLElement>('#glBoard .board-seat-number[data-form-seat="2"]').click();
  expect(el('#glBoard .board-token.ally[data-seat="2"][data-member="mage-1"]')).toBeTruthy();
  expect(el('#glBoard .board-token.ally[data-seat="5"][data-member="mage-1"]')).toBeFalsy();
  expect(el('#glBoard .board-token.ally[data-seat="5"][data-member="swordsman-2"]')).toBeTruthy();

  // The member card shows the archer on the seat she took.
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats .seat[data-seat="3"][data-id^="archer"]')).toBeTruthy();
});

test('the roster, the board and the fight show the members faces', async () => {
  // The roster shows a portrait on every member, loaded from the member art.
  showGuildTab('roster');
  const portraits = [...el('#glRoster').querySelectorAll<HTMLImageElement>('img.roster-emblem')];
  expect(portraits.length).toBeGreaterThan(0);
  await expect
    .poll(() => portraits.every(image => image.complete && image.naturalWidth > 0), { timeout: 15000 })
    .toBe(true);
  // Every face is cut to the pointed arch with a gold rim.
  for (const image of portraits) expect(getComputedStyle(image).clipPath).toContain('polygon');

  // The build board shows the small face inside each ally token.
  openLeagueMatch('novice', 1);
  const boardMembers = [...el('#glBoard').querySelectorAll<HTMLElement>('.board-token.ally')]
    .map(node => node.dataset.member)
    .filter((id): id is string => !!id);
  expect(boardMembers.length).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        boardMembers.every(id => {
          const image = memberFaceImage(id);
          return !!image && image.complete && image.naturalWidth === 64;
        }),
      { timeout: 15000 },
    )
    .toBe(true);
  for (const face of el('#glBoard').querySelectorAll<HTMLImageElement>('img.board-face')) {
    expect(getComputedStyle(face).clipPath).toContain('polygon');
  }

  // The fight's member cards show the same small face, and the screen still fits one viewport.
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const seatFaces = [...el('#glFightSeats').querySelectorAll<HTMLImageElement>('img.seat-emblem')];
  expect(seatFaces.length).toBeGreaterThan(0);
  await expect
    .poll(() => seatFaces.every(image => image.complete && image.naturalWidth === 64), { timeout: 15000 })
    .toBe(true);
  for (const face of seatFaces) expect(getComputedStyle(face).clipPath).toContain('polygon');
  // The lower band carries the panel emblem behind the plans and the log.
  expect(getComputedStyle(el('.fight-bottom')).backgroundImage).toContain('panel-emblem');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('a flying enemy rises in the air and comes down to the ground', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'sky');
  // Everyone guards, so the harpies stay alive through several flights and landings.
  for (let member = 0; member < 4; member++) {
    selectMember(member);
    const rows = el('#glParty').querySelectorAll(`.rule[data-member="${member}"]`);
    for (let slot = 0; slot < rows.length; slot++) {
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, 'alwaysSelf');
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, 'guard');
    }
  }
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const harpy = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#glStage .field-unit[data-kind="harpy"]');
  await expect.poll(() => harpy()?.dataset.airborne, { timeout: 15000 }).toBe('true');
  const airborneLift = Number(harpy()?.dataset.lift ?? 0);
  expect(airborneLift).toBeGreaterThan(0);

  // While it is down the stage draws it on the ground, and a melee can reach it.
  await expect.poll(() => harpy()?.dataset.airborne, { timeout: 15000 }).toBe('false');
  await expect.poll(() => Number(harpy()?.dataset.lift ?? 0), { timeout: 15000 }).toBe(0);
});

test('the fight and the build keep their frames free of scroll with many enemies and four members', () => {
  // The horde league's swarm match: four members and six enemies.
  openLeagueMatch('horde', 3);
  noScroll(el('#glBoard'), 'board');
  noScroll(el('#glParty'), 'rules');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]')).toHaveLength(6);
  // A chip in the narrow four-member row wraps its whole sentence instead of ending it with an ellipsis.
  const chipWords = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip-text')];
  expect(chipWords.length).toBeGreaterThan(0);
  for (const words of chipWords) {
    expect(getComputedStyle(words).whiteSpace).toBe('normal');
    expect(words.scrollWidth).toBeLessThanOrEqual(words.clientWidth + 1);
  }
  noScroll(el('.topbar'), 'top band');
  noScroll(el('#glStage'), 'field');
  noScroll(el('.fight-seats'), 'member cards');
  const log = el('#glLog');
  expect(log.querySelectorAll('.log-line').length).toBeGreaterThan(0);
  expect(log.scrollTop + log.clientHeight).toBeGreaterThanOrEqual(log.scrollHeight - 1);

  // The largest encounter has eight enemies, and the trial keeps four members.
  openTrial();
  change('#glEncounter', 'pack');
  noScroll(el('#glBoard'), 'board');
  noScroll(el('#glParty'), 'rules');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]')).toHaveLength(8);
  noScroll(el('.topbar'), 'top band');
  noScroll(el('#glStage'), 'field');
  noScroll(el('.fight-seats'), 'member cards');
});

test('a back enemy plate keeps clear of the front pictures and of the other plates', () => {
  const fighters = (): HTMLElement[] => [
    ...el('#glStage').querySelectorAll<HTMLElement>('.field-unit[data-side="enemy"]'),
  ];

  // A tough front with a healer behind: the shaman's plate must miss the golem's face (the top half of its picture).
  openTrial();
  change('#glEncounter', 'guard');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const golem = fighters().find(node => node.dataset.kind === 'golem' && node.dataset.row === 'front');
  const shaman = fighters().find(node => node.dataset.kind === 'shaman' && node.dataset.row === 'back');
  expect(golem, 'a golem in front').toBeTruthy();
  expect(shaman, 'a shaman behind').toBeTruthy();
  const head = stageRect(golem!, 'art');
  expect(head.right - head.left).toBeGreaterThan(0);
  head.bottom = head.top + Number(golem!.dataset.artHeight) * STAGE_VIEW.plateArtHeadRatio;
  expect(head.bottom).toBeGreaterThan(head.top);
  const plate = stageRect(shaman!, 'plate');
  expect(plate.right - plate.left).toBeGreaterThan(0);
  expect(plate.bottom - plate.top).toBeGreaterThan(0);
  expect(rectsOverlap(plate, head)).toBe(false);

  // The largest encounter holds eight enemies: no two plates touch.
  openTrial();
  change('#glEncounter', 'pack');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const plates = fighters().map(node => stageRect(node, 'plate'));
  expect(plates).toHaveLength(8);
  for (const plate of plates) {
    expect(plate.right - plate.left).toBeGreaterThan(0);
    expect(plate.bottom - plate.top).toBeGreaterThan(0);
  }
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      expect(rectsOverlap(plates[i]!, plates[j]!), `plates ${i} and ${j}`).toBe(false);
    }
  }
});

test('the fight keeps the matchup chart and the seed in an info popup', () => {
  openTrial();
  change('#glDungeon', 'single');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The chart and the seed stay out of the top row until the info button asks for them.
  const info = el<HTMLElement>('#glFightInfo');
  expect(info.hidden).toBe(true);
  expect(el('#glElementChart').closest('#glFightInfo')).toBe(info);
  expect(el('#glSeed').closest('#glFightInfo')).toBe(info);
  expect(el('.topbar').querySelector('#glElementChart')).toBeNull();

  const button = el<HTMLButtonElement>('#glFightInfoButton');
  button.click();
  expect(info.hidden).toBe(false);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(info.querySelector('.element-chain')).not.toBeNull();
  expect(info.querySelector('.element-chart-pairs')).not.toBeNull();
  expect(el('#glSeed').textContent).not.toBe('-');
  noScroll(info, 'battle info');

  el<HTMLButtonElement>('#glFightInfoClose').click();
  expect(info.hidden).toBe(true);
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the battle result leads on to the next match, a rebuild, or the guild', () => {
  // Start from a fresh arena so the first match is the one to fight.
  resetLeague('novice');
  leagueMatch(0).click();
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
  leagueMatch(0).click();
  for (let member = 0; member < 3; member++) {
    selectMember(member);
    const rows = el('#glParty').querySelectorAll(`.rule[data-member="${member}"]`);
    for (let slot = 0; slot < rows.length; slot++) {
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, 'alwaysSelf');
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, 'guard');
    }
  }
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

test('a downed member and the member pushed into its seat keep their names apart', () => {
  // Start from a fresh roster: one swordsman in front and an archer and a mage in back.
  resetLeague('novice');
  openTrial();
  change('#glEncounter', 'sky');
  change('#glLevel', '2');
  select('#glPreset').value = 'naive';
  el<HTMLButtonElement>('#glLoadPreset').click();
  el<HTMLButtonElement>('[data-speed="instant"]').click();

  // A seat of both a downed member and the living one pushed into it.
  const sharedSeat = (): HTMLElement | null => {
    for (const stack of el('#glFightSeats').querySelectorAll<HTMLElement>('.seat-stack')) {
      if (stack.querySelector('.seat-layered') && stack.querySelector('.seat:not(.seat-layered)')) return stack;
    }
    return null;
  };
  // The seed changes every fight, so a few fights find the front row falling before the back row does.
  let stack: HTMLElement | null = null;
  for (let i = 0; i < 12 && !stack; i++) {
    if (!$fight().hidden) el<HTMLButtonElement>('#glRebuild').click();
    el<HTMLButtonElement>('#glFight').click();
    stack = sharedSeat();
  }
  expect(stack).not.toBeNull();
  // The thin downed line and the full card still fit the member cards' frame at 1280x800.
  noScroll(el('.fight-seats'), 'member cards');

  // The pushed member keeps the usual face, name, HP and gauge on the full card.
  const living = stack!.querySelector<HTMLElement>('.seat:not(.seat-layered)');
  expect(living).not.toBeNull();
  for (const part of ['.seat-emblem', '.seat-name', '.bar.hp', '.seat-gauge']) {
    expect(living!.querySelector(part), part).not.toBeNull();
  }

  // Both names are drawn, and the two text boxes do not touch.
  const names = [...stack!.querySelectorAll<HTMLElement>('.seat-name')];
  expect(names).toHaveLength(2);
  for (const name of names) {
    expect((name.textContent ?? '').trim().length).toBeGreaterThan(0);
    const box = name.getBoundingClientRect();
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
  }
  const first = names[0].getBoundingClientRect();
  const second = names[1].getBoundingClientRect();
  const apart =
    first.right <= second.left ||
    second.right <= first.left ||
    first.bottom <= second.top ||
    second.bottom <= first.top;
  expect(apart).toBe(true);
});

// A real click (not a dispatched event) on a rule's words opens its list and keeps it open, so the rule can be changed.
test('a real click on a rule word opens its list and keeps it open', async () => {
  openLeagueMatch('novice', 0);
  selectMember(0);
  for (const role of ['when', 'then']) {
    const word = el<HTMLButtonElement>(`#glParty [data-member="0"][data-slot="0"][data-role="${role}-word"]`);
    await userEvent.click(word);
    const part = word.parentElement as HTMLElement;
    const select = el<HTMLSelectElement>(`#glParty [data-member="0"][data-slot="0"][data-role="${role}"]`);
    expect(part.classList.contains('open'), `${role} part open`).toBe(true);
    expect(getComputedStyle(select).display, `${role} select shown`).not.toBe('none');
    expect(document.activeElement, `${role} select focused`).toBe(select);
    select.blur();
  }
});

test('a state tag does not change a card height, and a lone front card stays within half the row', async () => {
  resetLeague('novice');
  openLeagueMatch('novice', 0);
  // Everyone guards, so a state stays on each card while the battle runs.
  for (let member = 0; member < 3; member++) {
    selectMember(member);
    const rows = el('#glParty').querySelectorAll(`.rule[data-member="${member}"]`);
    for (let slot = 0; slot < rows.length; slot++) {
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, 'alwaysSelf');
      change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, 'guard');
    }
  }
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

test('the result frame of a win fits all its parts and closes on the first click', () => {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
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

test('the member cards keep the last battle counts and HP until the next fight starts', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');

  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect.poll(() => el<HTMLElement>('#glResult').hidden, { timeout: 15000 }).toBe(false);

  // Let the glow redraw that follows the last action pass, then read the cards.
  await new Promise(resolve => setTimeout(resolve, 800));
  const hp = [...el('#glFightSeats').querySelectorAll('.fight-hp-value')].map(node => node.textContent ?? '');
  expect(hp.length).toBeGreaterThan(0);
  expect(hp.every(text => /\d+\s*\/\s*\d+/.test(text))).toBe(true);
  const counts = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip')].map(node =>
    Number(node.dataset.count),
  );
  expect(counts.some(count => count > 0)).toBe(true);

  // The next battle starts every chip again at zero.
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glAgain').click();
  const fresh = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip')].map(node => node.dataset.count);
  expect(fresh.every(count => count === '0')).toBe(true);
  el<HTMLButtonElement>('#glRebuild').click();
});

test('the trial buttons stay clear of the league cards on a short screen', async () => {
  await page.viewport(1280, 640);
  try {
    openGuild();
    showGuildTab('leagues');
    const button = el<HTMLButtonElement>('#glTrialSingle');
    button.scrollIntoView({ block: 'center' });
    const rect = button.getBoundingClientRect();
    expect(rect.width).toBeGreaterThan(0);
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    expect(hit === button || button.contains(hit)).toBe(true);
    button.click();
    expect($build().hidden).toBe(false);
    expect(select('#glDungeon').value).toBe('single');
  } finally {
    openGuild();
    await page.viewport(1280, 800);
  }
});
