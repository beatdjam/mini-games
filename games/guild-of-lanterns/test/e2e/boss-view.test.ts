// The forest lord's look before the dive and in the result frame, and the boss name plate on the stage.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { BOSSES } from '../../src/data/bosses.ts';
import { bootPage, change, noScroll, openTrial, setSeed, showGuildTab, stageRect } from './helpers.ts';
import { forestLordGuild } from './bossFixture.ts';

beforeAll(async () => {
  await bootPage(forestLordGuild());
});

function openForest(): void {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
}

function sendToBoss(): void {
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
}

test('the departure previews the forest lord, and the result marks only the first defeat', async () => {
  openForest();
  const floors = el('#glDungeonFloors').querySelectorAll<HTMLElement>('.floor-chip');
  expect(floors).toHaveLength(5);
  // The last floor is past the departure's sight, so it reads only as its omen word.
  expect(floors[4]!.textContent).toBe(t('omen.lord'));
  expect(floors[4]!.dataset.omen).toBe('lord');
  expect(floors[4]!.dataset.boss).toBeUndefined();
  expect(floors[4]!.textContent).not.toContain(t('boss.cleared'));
  const preview = el<HTMLElement>('#glDiveBoss');
  expect(preview.hidden).toBe(false);
  expect(preview.textContent).toContain(t('enemy.forestLord'));
  expect(preview.textContent).toContain(t('boss.style.forestLord'));
  expect(preview.textContent).not.toContain(t('boss.cleared'));
  noScroll(el<HTMLElement>('#glBuild'), 'forest departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  await setSeed(0);
  sendToBoss();
  const result = el<HTMLElement>('#glDiveResult');
  expect(result.hidden).toBe(false);
  expect(result.querySelector('.result-headline')?.textContent).toBe(t('dive.end.clear'));
  const headline = result.querySelector<HTMLElement>('.result-headline');
  expect(headline?.nextElementSibling?.classList.contains('result-boss')).toBe(true);
  const boss = result.querySelector<HTMLElement>('.result-boss');
  expect(boss?.textContent).toContain(t('boss.defeated', { name: t('enemy.forestLord') }));
  expect(boss?.textContent).toContain(
    t('boss.firstReward', {
      money: BOSSES.forestLord.first.money,
      materials: BOSSES.forestLord.first.materials,
    }),
  );
  expect(boss?.textContent).toContain(t('boss.leagueUnlocked', { league: t('league.horde') }));
  expect(result.textContent).toContain(
    t('dive.recordUpdateClear', { dungeon: t('dungeon.forest'), before: 0, after: 5 }),
  );
  noScroll(result, 'boss result frame');
  const frame = result.getBoundingClientRect();
  const battle = el('#glBattle').getBoundingClientRect();
  expect(frame.top).toBeGreaterThanOrEqual(battle.top - 1);
  expect(frame.bottom).toBeLessThanOrEqual(battle.bottom + 1);

  el<HTMLButtonElement>('#glGuildReturn').click();
  openForest();
  expect(el('#glDungeonFloors').querySelectorAll<HTMLElement>('.floor-chip')[4]!.textContent).toContain(
    t('boss.cleared'),
  );
  expect(el<HTMLElement>('#glDiveBoss').textContent).toContain(t('boss.cleared'));
  noScroll(el<HTMLElement>('#glBuild'), 'departure after the boss');

  await setSeed(0);
  sendToBoss();
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.clear'));
  expect(el('#glDiveResult .result-boss')).toBeNull();
  expect(el('#glDiveResult').textContent).not.toContain(t('boss.defeated', { name: t('enemy.forestLord') }));
});

test('the forest lord name plate is larger and marked as the boss on the stage', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'lord');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect
    .poll(() => document.querySelectorAll('#glStage .field-unit[data-side="enemy"]').length, { timeout: 15000 })
    .toBeGreaterThan(0);
  const units = [...document.querySelectorAll<HTMLElement>('#glStage .field-unit[data-side="enemy"]')];
  const lord = units.find(unit => unit.dataset.kind === 'forestLord')!;
  const harpy = units.find(unit => unit.dataset.kind === 'harpy')!;
  expect(lord.dataset.boss).toBe('true');
  expect(harpy.dataset.boss).toBe('false');
  const lordPlate = stageRect(lord, 'plate');
  const harpyPlate = stageRect(harpy, 'plate');
  expect(lordPlate.bottom - lordPlate.top).toBeGreaterThan(harpyPlate.bottom - harpyPlate.top);
  expect(lordPlate.right - lordPlate.left).toBeGreaterThan(harpyPlate.right - harpyPlate.left);
});
