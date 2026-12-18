// The departure shows only one omen word for floors past the visible range, an archer widens the range by one floor,
// and the retreat row can pick the next-floor omen condition.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { OMEN_KINDS } from '../../src/data/omen.ts';
import { noviceConqueredBeforeBossGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, select, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredBeforeBossGuild());
});

function floorChips(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('#glDungeonFloors .floor-chip')];
}

test('floors past the visible range show one omen word, and an archer in the party shows one floor more', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();

  let chips = floorChips();
  expect(chips).toHaveLength(5);
  expect(chips[0]!.textContent).toBe(t('dungeon.floor', { n: 1, name: t('encounter.sky') }));
  expect(chips[2]!.textContent).toBe(t('dungeon.floor', { n: 3, name: t('encounter.gale') }));
  // The party has an archer, so floor 4 is still shown in full and only the lord's floor is an omen.
  expect(chips[3]!.textContent).toContain(t('encounter.guard'));
  expect(chips[4]!.textContent).toBe(t('omen.lord'));
  expect(chips[4]!.dataset.omen).toBe('lord');
  expect(chips[4]!.classList.contains('omen-floor')).toBe(true);
  expect((chips[4] as HTMLButtonElement).disabled).toBe(true);
  expect(chips[4]!.textContent).not.toContain(t('encounter.lord'));
  expect(chips[4]!.dataset.boss).toBeUndefined();

  // Pressing an omen floor does not switch the board: the first floor stays shown.
  chips[4]!.click();
  expect(floorChips()[0]!.classList.contains('active')).toBe(true);
  expect(el('#glBoard .board-token.enemy[data-enemy-kind="golem"]')).toBeTruthy();
  noScroll(el<HTMLElement>('#glBuild'), 'forest departure with omen floors');

  // Without an archer the visible range is one floor shorter, so floor 4 also reads as its omen.
  const archer = el<HTMLButtonElement>('#glDivePicks [data-dive-pick="archer-1"]');
  expect(archer.getAttribute('aria-pressed')).toBe('true');
  archer.click();
  chips = floorChips();
  expect(chips[2]!.textContent).toBe(t('dungeon.floor', { n: 3, name: t('encounter.gale') }));
  expect(chips[3]!.textContent).toBe(t('omen.tough'));
  expect(chips[3]!.dataset.omen).toBe('tough');
  expect(chips[4]!.textContent).toBe(t('omen.lord'));

  // Putting the archer back shows floor 4 in full again.
  el<HTMLButtonElement>('#glDivePicks [data-dive-pick="archer-1"]').click();
  chips = floorChips();
  expect(chips[3]!.textContent).toContain(t('encounter.guard'));
  expect(chips[3]!.dataset.omen).toBeUndefined();
});

test('the retreat row offers the next-floor omen condition and its four omen words', () => {
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  const when = select('#glRetreat [data-role="when"]');
  expect([...when.options].map(option => option.value)).toContain('nextFloorOmen');
  change('#glRetreat [data-role="when"]', 'nextFloorOmen');

  const value = select('#glRetreat [data-role="value"]');
  expect(value.hidden).toBe(false);
  expect([...value.options].map(option => option.value)).toEqual([...OMEN_KINDS]);
  expect([...value.options].map(option => option.textContent)).toEqual(OMEN_KINDS.map(omen => t(`omen.${omen}`)));
  change('#glRetreat [data-role="value"]', 'tough');
  expect(el('#glRetreat [data-role="when-word"]').textContent).toBe(t('dive.retreatOmen', { omen: t('omen.tough') }));
  noScroll(el<HTMLElement>('#glBuild'), 'forest departure with the omen retreat');
});
