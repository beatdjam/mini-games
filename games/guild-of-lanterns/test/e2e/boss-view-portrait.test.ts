// A phone held upright: the forest lord's departure preview and the first-defeat result stay inside the screen, and
// the second defeat leaves the result line out.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';
import { forestLordGuild } from './bossFixture.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  await bootPage(forestLordGuild(), {}, { width: W, height: H });
});

function openForest(): void {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
}

function noSideScroll(name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(W);
}

function sendToBoss(): void {
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
}

test('the boss preview and the first-defeat result fit the portrait screen, and the second result drops the line', async () => {
  openForest();
  noSideScroll('departure');
  const build = el<HTMLElement>('#glBuild');
  expect(build.scrollWidth, 'departure build').toBeLessThanOrEqual(build.clientWidth + 1);
  const floors = [...el('#glDungeonFloors').querySelectorAll<HTMLElement>('.floor-chip')];
  expect(floors[4]!.textContent).toContain(t('encounter.lord'));
  const preview = el<HTMLElement>('#glDiveBoss');
  expect(preview.hidden).toBe(false);
  expect(preview.textContent).toContain(t('enemy.forestLord'));
  expect(preview.textContent).toContain(t('boss.style.forestLord'));
  expect(preview.textContent).not.toContain(t('boss.cleared'));
  for (const chip of floors) {
    chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rect = chip.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
  }
  const previewRect = preview.getBoundingClientRect();
  expect(previewRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(previewRect.right).toBeLessThanOrEqual(W + 0.5);
  expect(preview.scrollWidth).toBeLessThanOrEqual(preview.clientWidth + 1);

  await setSeed(0);
  sendToBoss();
  const result = el<HTMLElement>('#glDiveResult');
  expect(result.hidden).toBe(false);
  expect(result.querySelector('.result-headline')?.textContent).toBe(t('dive.end.clear'));
  const boss = result.querySelector<HTMLElement>('.result-boss');
  expect(boss?.textContent).toContain(t('boss.defeated', { name: t('enemy.forestLord') }));
  noSideScroll('boss result');
  expect(result.scrollWidth).toBeLessThanOrEqual(result.clientWidth + 1);
  const bossRect = boss!.getBoundingClientRect();
  expect(bossRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(bossRect.right).toBeLessThanOrEqual(W + 0.5);
  expect(boss!.scrollWidth).toBeLessThanOrEqual(boss!.clientWidth + 1);

  el<HTMLButtonElement>('#glGuildReturn').click();
  openForest();
  noSideScroll('departure after the boss');
  expect(el<HTMLElement>('#glDiveBoss').textContent).toContain(t('boss.cleared'));
  expect(el('#glDungeonFloors').querySelectorAll<HTMLElement>('.floor-chip')[4]!.textContent).toContain(
    t('boss.cleared'),
  );

  await setSeed(0);
  sendToBoss();
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.clear'));
  expect(el('#glDiveResult .result-boss')).toBeNull();
  noSideScroll('second boss result');
});
