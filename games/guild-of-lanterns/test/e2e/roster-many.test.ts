import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(fullRosterGuild());
});

test('the roster at the barracks’ top keeps every card on one screen, and every name whole', () => {
  showGuildTab('roster');
  // The barracks' last stage holds fourteen members.
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(14);
  // Nothing scrolls at 1280×800.
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  // Every card shows its member's name whole, with no cut-off.
  const names = [...el('#glRoster').querySelectorAll<HTMLElement>('.roster-name')];
  expect(names).toHaveLength(14);
  for (const name of names) {
    expect(name.textContent?.trim()).not.toBe('');
    expect(name.scrollWidth, name.textContent ?? '').toBeLessThanOrEqual(name.clientWidth + 1);
  }
});

test('a card keeps the face, the name, the class, level and state, and leaves the numbers to the detail', () => {
  showGuildTab('roster');
  const teacher = el<HTMLElement>('#glRoster [data-roster-member="mage-2"]');
  expect(teacher.querySelector('.roster-name')?.textContent).toBe(t('member.mage-2'));
  expect(teacher.querySelector('.roster-meta')?.textContent).toBe(t('class.mage'));
  expect(teacher.querySelector('.roster-level')).toBeTruthy();
  expect(teacher.querySelector('[data-mark="teacher"]')?.textContent).toBe(t('guild.teacher'));
  expect(teacher.querySelector('.roster-stats')).toBeNull();
  expect(teacher.querySelector('[data-skill]')).toBeNull();
  // A stranded member names its dungeon and floors in the mark's words.
  const stranded = el<HTMLElement>('#glRoster .roster-member.stranded');
  expect(stranded.querySelector('[data-mark="stranded"]')?.textContent).toContain(t('dungeon.forest'));
});
