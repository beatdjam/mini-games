// The departure offers the carry retreat with its shares, the fight screen shows the load in its top band, and a full
// load turns the dive back with the condition named in the floor line.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import type { GuildProgress } from '../../src/logic/arena.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { experienceForLevel, guildLevelCap } from '../../src/logic/growth.ts';
import { forestLordGuild } from './bossFixture.ts';
import { bootPage, change, select, setSeed, showGuildTab } from './helpers.ts';

const PER_FLOOR = DIVE_TUNE.moneyPerFloor + DIVE_TUNE.materialsPerFloor * DIVE_TUNE.carryMaterialWeight;
// A floor's load fills the capacity after this many floors; the rest is left behind.
const FULL_FLOORS = Math.floor(DIVE_TUNE.carryCapacity / PER_FLOOR);

// A guild whose party and rules clear the forest and the catacomb at the fixed seed, with everyone at the level cap.
function carryGuild(): GuildProgress {
  const progress = forestLordGuild();
  for (const id of progress.roster)
    progress.memberExp[id] = experienceForLevel(guildLevelCap(progress.conquered.length));
  return progress;
}

beforeAll(async () => {
  await bootPage(carryGuild());
});

test('the carry retreat is offered, the fight screen shows the load, and an 80% load turns the dive back', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();

  const when = select('#glRetreat [data-role="when"]');
  expect([...when.options].map(option => option.value)).toContain('carryAtLeast');
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'carryAtLeast');
  const value = select('#glRetreat [data-role="value"]');
  expect([...value.options].map(option => option.value)).toEqual(
    DIVE_TUNE.retreatCarryPctSteps.map(step => String(step)),
  );
  change('#glRetreat [data-role="value"]', '80');
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatCarry', { pct: 80 }));

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glDiveStatus').textContent).toContain(t('dive.carry', { n: 0, max: DIVE_TUNE.carryCapacity }));

  el<HTMLButtonElement>('[data-speed="instant"]').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  const result = el('#glDiveResult').textContent ?? '';
  expect(result).toContain(t('dive.money', { n: FULL_FLOORS * DIVE_TUNE.moneyPerFloor }));
  expect(result).toContain(t('dive.materials', { n: FULL_FLOORS * DIVE_TUNE.materialsPerFloor }));
  expect(result).not.toContain(t('dive.carryOverflow', { money: 1, materials: 1 }));
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.carry', {
      n: FULL_FLOORS * PER_FLOOR,
      max: DIVE_TUNE.carryCapacity,
    }),
  );
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.retreatRowHeld', { row: 1, condition: t('dive.retreatCarry', { pct: 80 }) }),
  );
  el<HTMLButtonElement>('#glGuildReturn').click();
});

test('a full load turns the dive back at the fullest share the load can reach', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="catacomb"]').click();
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'carryAtLeast');
  change('#glRetreat [data-role="value"]', '80');
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatCarry', { pct: 80 }));

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  const result = el('#glDiveResult').textContent ?? '';
  expect(result).toContain(t('dive.depth', { n: FULL_FLOORS }));
  expect(result).toContain(t('dive.money', { n: FULL_FLOORS * DIVE_TUNE.moneyPerFloor }));
  expect(result).toContain(t('dive.materials', { n: FULL_FLOORS * DIVE_TUNE.materialsPerFloor }));
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.carry', { n: FULL_FLOORS * PER_FLOOR, max: DIVE_TUNE.carryCapacity }),
  );
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.retreatRowHeld', { row: 1, condition: t('dive.retreatCarry', { pct: 80 }) }),
  );
});
