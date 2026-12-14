// The growth views: the guild's cap beside the tabs, the enemies' level and the cap a conquest raises on a league card,
// a member's level on its card with the pace and band in its detail, and the level a dive raised on the result.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { ARENA_ENEMY_LEVELS } from '../../src/data/growth.ts';
import type { LeagueId } from '../../src/data/leagues.ts';
import { experienceForLevel, guildLevelCap } from '../../src/logic/growth.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, openGuild, openLeague, setSeed, showGuildTab } from './helpers.ts';

// The party stands one point under its next level, so the dive's experience raises every member. A bench member waits
// at the guild's cap, so its card shows the cap's word in place of the band.
function growthGuild() {
  const progress = noviceConqueredGuild();
  for (const id of progress.arenaParty.members) progress.memberExp[id] = experienceForLevel(6) - 1;
  progress.memberExp['cleric-1'] = experienceForLevel(guildLevelCap(progress.conquered.length));
  return progress;
}

// The league card's enemy level line, built from the table: one value when the range has no step, a range otherwise.
function enemyLevelLine(id: LeagueId): string {
  const range = ARENA_ENEMY_LEVELS[id];
  return range.start === range.max
    ? t('guild.enemyLevelOne', { n: range.start })
    : t('guild.enemyLevel', { min: range.start, max: range.max });
}

beforeAll(async () => {
  await bootPage(growthGuild());
});

// Open a member's detail from its card and return the panel.
function openDetail(id: string): HTMLElement {
  el<HTMLButtonElement>(`#glRoster [data-roster-member="${id}"] .roster-name`).click();
  return el<HTMLElement>('#glRosterDetail');
}

function closeDetail(): void {
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
}

test('a member’s card carries its level against the cap, and the detail carries the pace and band', () => {
  showGuildTab('roster');
  const lisa = el('#glRoster [data-roster-member="swordsman-1"]');
  expect(lisa.textContent).toContain(t('guild.levelOfCap', { n: 5, cap: 10 }));
  expect(lisa.textContent).not.toContain(t('growth.early'));
  expect(lisa.querySelector('.level-band')).toBeNull();
  const early = openDetail('swordsman-1');
  expect(early.querySelector('.roster-detail-growth')?.textContent).toBe(t('growth.early'));
  const band = early.querySelector<HTMLElement>('.roster-detail-exp .level-band');
  expect(band).not.toBeNull();
  expect(Number.parseFloat(band!.querySelector<HTMLElement>('span')?.style.width ?? '0')).toBeLessThan(100);
  closeDetail();

  const kou = el('#glRoster [data-roster-member="swordsman-2"]');
  expect(kou.textContent).toContain(t('guild.levelOfCap', { n: 5, cap: 10 }));
  expect(openDetail('swordsman-2').querySelector('.roster-detail-growth')?.textContent).toBe(t('growth.late'));
  expect(el('#glRosterDetail .roster-detail-exp .level-band')).not.toBeNull();
  closeDetail();

  const noa = el('#glRoster [data-roster-member="cleric-1"]');
  expect(noa.textContent).toContain(t('guild.levelOfCap', { n: 10, cap: 10 }));
  const capped = openDetail('cleric-1');
  expect(capped.querySelector('.roster-detail-exp .level-cap')?.textContent).toBe(t('guild.capReached'));
  expect(capped.querySelector('.roster-detail-exp .level-band')).toBeNull();
  closeDetail();

  // The normal pace names itself in the detail too, and still has a band there.
  const normal = openDetail('archer-1');
  expect(normal.querySelector('.roster-detail-growth')?.textContent).toBe(t('growth.normal'));
  expect(normal.querySelector('.roster-detail-exp .level-band')).not.toBeNull();
  closeDetail();

  // The guild's cap sits beside the tabs.
  expect(el('#glGuildCap').textContent).toBe(t('guild.levelCap', { n: 10 }));
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the build screen’s member card carries the same level and band', () => {
  openLeague('novice');
  const row = el<HTMLElement>('#glMemberHead .build-member-level');
  expect(row.hidden).toBe(false);
  expect(row.textContent).toContain(t('guild.memberLevel', { n: 5 }));
  expect(row.querySelector('.level-band')).not.toBeNull();
  openGuild();
});

test('a league card names the enemies’ level and the cap its conquest raises', () => {
  showGuildTab('leagues');
  const novice = el('#glLeagues [data-league="novice"]');
  expect(novice.querySelector('.league-level')?.textContent).toBe(enemyLevelLine('novice'));
  // A conquered league has no cap left to raise.
  expect(novice.querySelector('.league-cap')).toBeNull();

  const horde = el('#glLeagues [data-league="horde"]');
  expect(horde.querySelector('.league-level')?.textContent).toBe(enemyLevelLine('horde'));
  expect(horde.querySelector('.league-cap')?.textContent).toBe(t('guild.conquestCap', { n: 15 }));
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('a fixed-seed dive names the level each member raised to', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));

  const rows = [...el('#glDiveResult').querySelectorAll<HTMLElement>('.dive-exp-row')];
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    expect(row.querySelector('.dive-exp-level')?.textContent).toBe(t('guild.levelUp', { before: 5, after: 6 }));
  }
  el<HTMLButtonElement>('#glGuildReturn').click();
});
