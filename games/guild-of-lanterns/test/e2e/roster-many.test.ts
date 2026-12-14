import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(fullRosterGuild());
});

test('the roster at the barracks’ top keeps every card on one screen, and every name whole', () => {
  showGuildTab('roster');
  // The barracks' last stage holds fourteen members: four in the seats and ten on the bench.
  expect(el('#glRoster').querySelectorAll('.roster-member')).toHaveLength(14);
  expect(el('#glRoster [data-roster-bench]').querySelectorAll('.roster-member')).toHaveLength(10);
  // Nothing scrolls at 1280×800; the bench keeps its one row, so the extra cards go sideways.
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  const bench = el<HTMLElement>('#glRoster [data-roster-bench]');
  expect(bench.scrollHeight).toBeLessThanOrEqual(bench.clientHeight);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  // Every card shows its member's name whole, with no cut-off.
  const names = [...el('#glRoster').querySelectorAll<HTMLElement>('.roster-name')];
  expect(names).toHaveLength(14);
  for (const name of names) {
    expect(name.textContent?.trim()).not.toBe('');
    expect(name.scrollWidth, name.textContent ?? '').toBeLessThanOrEqual(name.clientWidth + 1);
  }
});

test('a bench card keeps the face, the name, the class and level and its state, and puts the numbers in the title', () => {
  showGuildTab('roster');
  const teacher = el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="mage-2"]');
  expect(teacher.querySelector('.roster-name')?.textContent).toBe(t('member.mage-2'));
  expect(teacher.querySelector('.roster-meta')?.textContent).toBe(t('class.mage'));
  expect(teacher.querySelector('.roster-level')).toBeTruthy();
  expect(teacher.querySelector('.roster-role')?.textContent).toBe(t('guild.teacher'));
  // The numbers and the learned skills wait in the title, off the small face.
  const hp = teacher.querySelector<HTMLElement>('[data-stat="hp"] dd')?.textContent ?? '';
  expect(teacher.title).toContain(`${t('guild.stat.hp')} ${hp}`);
  expect(teacher.title).toContain(t('guild.skills'));
  expect(getComputedStyle(teacher.querySelector<HTMLElement>('.roster-stats')!).display).toBe('none');
  // A full party's bench still says why it waits, in the card's title.
  const benched = el<HTMLElement>('#glRoster [data-roster-bench] [data-roster-member="cleric-1"]');
  expect(benched.classList.contains('benched')).toBe(true);
  expect(benched.title).toContain(t('guild.rosterFull', { max: 4 }));
  // A stranded bench member still names its dungeon and floors, inside its one row.
  const stranded = el<HTMLElement>('#glRoster [data-roster-bench] .roster-member.stranded');
  expect(stranded.querySelector('.roster-state')?.textContent).toContain(t('dungeon.forest'));
});
