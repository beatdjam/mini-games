import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { normalizeFormation } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

// The arena keeps one party; the dive sends four other members.
const ARENA = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;
const DIVE = ['swordsman-2', 'archer-2', 'mage-2', 'swordsman-3'] as const;

const GUILD = allLeaguesConqueredGuild();
GUILD.arenaParty.members = [...ARENA];
normalizeFormation(GUILD);
const ARENA_PARTY = [...GUILD.arenaParty.members];
const ARENA_SEATS = { ...GUILD.arenaParty.seats };

beforeAll(async () => {
  await bootPage(GUILD);
});

function openForest(): void {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
}

function pickedIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')].map(
    chip => chip.dataset.divePick ?? '',
  );
}

test('a dive with other members leaves the arena party alone and comes back with its own party and retreat row', async () => {
  openForest();
  // The first departure starts from the arena party. Take it out and pick the dive's own members.
  for (const id of ARENA) el<HTMLButtonElement>(`#glDivePicks [data-dive-pick="${id}"]`).click();
  expect(pickedIds()).toEqual([]);
  for (const id of DIVE) el<HTMLButtonElement>(`#glDivePicks [data-dive-pick="${id}"]`).click();
  expect(pickedIds().sort()).toEqual([...DIVE].sort());
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatReached', { n: 1 }));

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));

  // The arena party kept its members and seats through the dive.
  const saved = loadGuildProgress();
  expect(saved.arenaParty.members).toEqual(ARENA_PARTY);
  expect(saved.arenaParty.seats).toEqual(ARENA_SEATS);

  // The next departure of the same dungeon opens with the party and the retreat row it sent.
  el<HTMLButtonElement>('#glGuildReturn').click();
  openForest();
  expect(pickedIds().sort()).toEqual([...DIVE].sort());
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatReached', { n: 1 }));
});
