// The departure's right column carries the retreat section above the plan, and the member with the most rule slots
// keeps every row inside the column, with three retreat rows.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, selectMember, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(allLeaguesConqueredGuild());
});

test('six gambit rows stay inside the rules column while three retreat rows sit in their own section', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();

  // The left column holds the destination and lineup; the right column holds the retreat section above the plan.
  const left = el<HTMLElement>('.build-left');
  const side = el<HTMLElement>('.build-side');
  expect(left.contains(el('#glBuildTop'))).toBe(true);
  expect(left.contains(el('#glLineup'))).toBe(true);
  expect(side.contains(el('#glRetreatSection'))).toBe(true);
  expect(side.contains(el('#glRetreat'))).toBe(true);

  // Every league conquered gives the member six rule slots: the most the screen has to show.
  selectMember(2);
  const rows = [...el('#glParty').querySelectorAll<HTMLElement>('.rule[data-member="2"]')];
  expect(rows).toHaveLength(6);
  const column = el<HTMLElement>('.build-rules').getBoundingClientRect();
  for (const row of rows) {
    const box = row.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(column.top - 0.5);
    expect(box.bottom).toBeLessThanOrEqual(column.bottom + 0.5);
    expect(box.left).toBeGreaterThanOrEqual(column.left - 0.5);
    expect(box.right).toBeLessThanOrEqual(column.right + 0.5);
  }
  noScroll(el<HTMLElement>('.build-rules'), 'rules column');

  for (let row = 1; row < 3; row++) el<HTMLButtonElement>('#glRetreat [data-role="add"]').click();
  expect(el('#glRetreat').querySelectorAll('.retreat-row')).toHaveLength(3);
  const section = el<HTMLElement>('#glRetreatSection').getBoundingClientRect();
  for (const row of el('#glRetreat').querySelectorAll<HTMLElement>('.retreat-row')) {
    const box = row.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(section.top - 0.5);
    expect(box.bottom).toBeLessThanOrEqual(section.bottom + 0.5);
  }

  noScroll(el<HTMLElement>('#glBuild'), 'dungeon departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});
