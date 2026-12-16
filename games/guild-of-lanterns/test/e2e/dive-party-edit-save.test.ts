// Two parties added from the dungeon tab are built on the departure screen, kept on the way back, read again from the
// save, and sent out together without diving first.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

const PARTY_ONE = ['swordsman-2', 'archer-2', 'mage-2'] as const;
const PARTY_TWO = ['swordsman-3', 'cleric-1', 'swordsman-1'] as const;
const GUILD = allLeaguesConqueredGuild();

beforeAll(async () => {
  await bootPage(GUILD);
});

function pickedIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')].map(
    chip => chip.dataset.divePick ?? '',
  );
}

function clickPick(id: string): void {
  el<HTMLButtonElement>(`#glDivePicks [data-dive-pick="${id}"]`).click();
}

function clearPicks(): void {
  for (const id of pickedIds()) clickPick(id);
}

function buildParty(members: readonly string[], floor: number): void {
  clearPicks();
  for (const id of members) clickPick(id);
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', String(floor));
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatReached', { n: floor }));
  el<HTMLButtonElement>('#glRememberParty').click();
}

test('two parties built on the departure screen stay with their members and go out together', async () => {
  showGuildTab('dungeons');
  expect(document.querySelectorAll('#glDungeons [data-party]')).toHaveLength(0);

  el<HTMLButtonElement>('#glDungeons [data-party-add]').click();
  buildParty(PARTY_ONE, 1);

  let saved = loadGuildProgress();
  expect(saved.diveParties).toHaveLength(1);
  expect([...saved.diveParties[0]!.members].sort()).toEqual([...PARTY_ONE].sort());
  expect(saved.diveParties[0]!.retreat).toEqual([{ when: { kind: 'reachedFloor', floor: 1 } }]);
  const firstCard = el<HTMLElement>(`#glDungeons [data-party="${saved.diveParties[0]!.id}"]`);
  expect(firstCard.querySelectorAll('.dive-party-member')).toHaveLength(PARTY_ONE.length);
  expect(firstCard.querySelector('.dive-party-retreat')?.textContent).toBe(t('dive.retreatReached', { n: 1 }));

  el<HTMLButtonElement>('#glDungeons [data-party-add]').click();
  buildParty(PARTY_TWO, 2);

  saved = loadGuildProgress();
  expect(saved.diveParties).toHaveLength(2);
  expect([...saved.diveParties[1]!.members].sort()).toEqual([...PARTY_TWO].sort());
  expect(saved.diveParties[1]!.retreat).toEqual([{ when: { kind: 'reachedFloor', floor: 2 } }]);
  expect(saved.diveParties.map(party => party.destination)).toEqual(['forest', 'cave']);

  // The save that a reload reads back still holds both parties with their members and retreat rows.
  const loaded = loadGuildProgress();
  expect(loaded.diveParties).toEqual(saved.diveParties);
  expect(document.querySelectorAll('#glDungeons [data-party]')).toHaveLength(2);
  for (const party of loaded.diveParties) {
    const card = el<HTMLElement>(`#glDungeons [data-party="${party.id}"]`);
    expect(card.querySelectorAll('.dive-party-member')).toHaveLength(party.members.length);
  }

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(document.querySelectorAll('#glDiveResult .batch-result-party')).toHaveLength(2);
});
