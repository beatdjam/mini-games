// The build screen's fixed last row: "otherwise -> <action>" sits under the numbered rules, cannot be moved or
// removed, and its action is one of the common four. The choice is saved per member.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, change, openLeague, select, selectMember } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('the fixed last row shows, and its action changes to guard', async () => {
  openLeague('novice');
  selectMember(0);

  const row = (): HTMLElement => el<HTMLElement>('#glParty .fallback-rule[data-member="0"]');
  expect(row().dataset.ruleSentence).toBe(`${t('builder.ruleOther')} ${t('builder.ruleArrow')} ${t('action.attack')}`);
  const picker = select('#glParty .fallback-rule[data-member="0"] [data-role="fallback"]');
  expect([...picker.options].map(item => item.value)).toEqual(['attack', 'guard', 'moveFront', 'moveBack']);

  change('#glParty .fallback-rule[data-member="0"] [data-role="fallback"]', 'guard');
  expect(row().dataset.fallback).toBe('guard');
  expect(row().querySelector('[data-role="fallback-word"]')?.textContent).toBe(t('action.guard'));
  expect(row().dataset.ruleSentence).toContain(t('action.guard'));

  // The choice is saved per member: picking another member and coming back shows it again.
  selectMember(1);
  selectMember(0);
  expect(row().dataset.fallback).toBe('guard');

  const { loadGuildProgress } = await import('../../src/ui/arenaSave.ts');
  expect(loadGuildProgress().fallbacks['swordsman-1']).toBe('guard');
});
