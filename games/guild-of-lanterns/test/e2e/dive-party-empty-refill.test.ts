// Remembering a forest party and opening the cave keeps a party to dive with, and reopening it after coming home
// still has its members picked.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(allLeaguesConqueredGuild());
});

function pickedIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')].map(
    chip => chip.dataset.divePick ?? '',
  );
}

async function diveOneFloor(seed: number): Promise<void> {
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(seed);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildReturn').click();
  showGuildTab('dungeons');
}

test('a cave departure after a forest party keeps its members through a dive and reopening', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  await diveOneFloor(0);
  const forest = loadGuildProgress().diveParties.find(party => party.destination === 'forest');
  expect(forest?.members.length).toBeGreaterThan(0);

  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="cave"]').click();
  const picks = pickedIds();
  expect(picks.length).toBeGreaterThan(0);
  const opened = loadGuildProgress();
  const forestAfterOpen = opened.diveParties.find(party => party.id === forest!.id);
  for (const id of picks) expect(forestAfterOpen?.members).not.toContain(id);

  await diveOneFloor(2);
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="cave"]').click();
  expect(pickedIds().length).toBeGreaterThan(0);
  const cave = loadGuildProgress().diveParties.find(party => party.destination === 'cave');
  expect(cave?.members.length).toBeGreaterThan(0);
});
