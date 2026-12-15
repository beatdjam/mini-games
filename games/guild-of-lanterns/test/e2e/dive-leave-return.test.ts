// "Bring home" ends a dive from the dungeon tab, pays what its cleared floors earned, and leaves its members ready.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { readyMemberIds } from '../../src/logic/arena.ts';
import { ARENA_SAVE_KEY, loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const MEMBERS = ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'];
const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: MEMBERS,
    seats: { 'swordsman-1': 1, 'cleric-1': 2, 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'never' } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

interface SavedArena {
  dives?: { floorIndex: number }[];
  diveParties?: { members: string[] }[];
  memberExp: Record<string, number>;
  money: number;
  materials: number;
}

function savedArena(): SavedArena {
  return JSON.parse(localStorage.getItem(ARENA_SAVE_KEY) ?? '{}') as SavedArena;
}

test('bringing a dive home ends it, pays what it cleared and leaves the members ready', async () => {
  showGuildTab('dungeons');
  const before = savedArena();
  const expBefore = Object.fromEntries(MEMBERS.map(id => [id, before.memberExp[id] ?? 0]));
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch="dive-party-1"]').click();
  await expect.poll(() => savedArena().dives?.[0]?.floorIndex, { timeout: 60000 }).toBe(1);
  el<HTMLButtonElement>('#glBackToGuild').click();
  showGuildTab('dungeons');

  const moneyBefore = savedArena().money;
  const materialsBefore = savedArena().materials;
  const back = el<HTMLButtonElement>('#glDungeons [data-party="dive-party-1"] [data-dive-return]');
  expect(back.textContent).toBe(t('guild.diveReturn'));
  back.click();

  const after = savedArena();
  expect(after.dives).toHaveLength(0);
  expect(after.diveParties?.[0]?.members).toEqual(MEMBERS);
  expect(after.money).toBe(moneyBefore + DIVE_TUNE.moneyPerFloor);
  expect(after.materials).toBe(materialsBefore + DIVE_TUNE.materialsPerFloor);
  for (const id of MEMBERS) expect(after.memberExp[id]).toBeGreaterThan(expBefore[id]!);
  for (const id of MEMBERS) expect(readyMemberIds(loadGuildProgress())).toContain(id);

  const card = el<HTMLElement>('#glDungeons [data-party="dive-party-1"]');
  expect(card.querySelector('.dive-party-status')).toBeNull();
  expect(card.querySelectorAll('.dive-party-member')).toHaveLength(MEMBERS.length);
  const launch = card.querySelector<HTMLButtonElement>('[data-party-launch]');
  expect(launch).not.toBeNull();
  expect(launch!.disabled).toBe(false);
  expect(el<HTMLElement>('#glDiveStates').hidden).toBe(true);
});
