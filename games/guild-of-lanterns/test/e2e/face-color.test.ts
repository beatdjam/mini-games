import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = freshGuild();
guild.members['swordsman-1'] = { ...guild.members['swordsman-1']!, faceColor: 'black' };

beforeAll(async () => {
  await bootPage(guild);
});

test('a coloured member shows the colour in its face file name, and an original member keeps the face file name', () => {
  showGuildTab('roster');
  const coloured = el<HTMLElement>('#glRoster [data-roster-member="swordsman-1"] img.roster-emblem');
  expect(coloured.getAttribute('src') ?? '').toContain('portrait-swordsman-1-black');
  const original = el<HTMLElement>('#glRoster [data-roster-member="archer-1"] img.roster-emblem');
  const src = original.getAttribute('src') ?? '';
  expect(src).toContain('portrait-archer-1');
  expect(src).not.toContain('portrait-archer-1-');

  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  expect(el<HTMLElement>('#glRosterDetail img.roster-detail-face').getAttribute('src') ?? '').toContain(
    'portrait-swordsman-1-black',
  );
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
});
