// The departure offers the "one ally HP" retreat condition, its three shares, and the dive turns back on it with the
// condition named in the floor line.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, select, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('the one-ally HP retreat is offered, can be chosen, and names the condition in the dive line', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();

  const when = select('#glRetreat [data-role="when"]');
  expect([...when.options].map(option => option.value)).toContain('anyAllyHpBelow');
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'anyAllyHpBelow');
  const value = select('#glRetreat [data-role="value"]');
  expect([...value.options].map(option => option.value)).toEqual(
    DIVE_TUNE.retreatAnyHpPctSteps.map(step => String(step)),
  );
  change('#glRetreat [data-role="value"]', '70');
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatAnyHp', { pct: 70 }));

  // With seed 0 one living ally ends the first floor under 70% while the party's total stays well above it.
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.retreatRowHeld', { row: 1, condition: t('dive.retreatAnyHp', { pct: 70 }) }),
  );
});
