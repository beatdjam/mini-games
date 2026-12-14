// A scout hired into the guild keeps the Japanese name its candidate came with, on the roster card and in the detail.
import { beforeAll, expect, test } from 'vitest';
import { el, setLang, t } from '@engine/core/index.ts';
import { hireScout } from '../../src/logic/arena.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = freshGuild();
const candidate = guild.scouts[0]!;
const nameKey = candidate.name;

beforeAll(async () => {
  guild.money = 500;
  expect(hireScout(guild, candidate.id)).toBe(true);
  await bootPage(guild);
  setLang('ja');
});

test('a scouted member shows its Japanese name on the roster and in the detail', () => {
  showGuildTab('roster');
  const card = el<HTMLElement>(`#glRoster [data-roster-bench] [data-roster-member="${candidate.id}"]`);
  const shown = card.querySelector('.roster-name')?.textContent ?? '';
  expect(shown).toBe(t(nameKey));
  expect(shown).not.toBe(nameKey);
  expect(shown).toMatch(/[\u3040-\u30ff]/);
  el<HTMLButtonElement>(`#glRoster [data-roster-member="${candidate.id}"] .roster-name`).click();
  expect(el('#glRosterDetail .roster-detail-name').textContent).toBe(shown);
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
});
