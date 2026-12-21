// Hiring a scout at the reception opens the hired member's detail on the reception tab.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = freshGuild();
guild.money = 500;

beforeAll(async () => {
  await bootPage(guild);
});

test('hiring a scout opens the hired member detail and the close button puts it away', () => {
  showGuildTab('reception');
  const candidate = loadGuildProgress().scouts[0]!;
  el<HTMLButtonElement>(`#glReception [data-scout-hire="${candidate.id}"]`).click();

  expect(loadGuildProgress().roster).toContain(candidate.id);
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.closest('#glReception')).not.toBeNull();
  expect(detail.querySelector('.roster-detail-name')?.textContent).toBe(t(candidate.name));
  expect(detail.querySelector('[data-scout-detail-hire]')).toBeNull();
  detail.querySelector<HTMLButtonElement>('.roster-detail-close')!.click();
  expect(el('#glRosterDetail')).toBeNull();

  showGuildTab('roster');
  expect(el(`#glRoster [data-roster-member="${candidate.id}"]`)).not.toBeNull();
});
