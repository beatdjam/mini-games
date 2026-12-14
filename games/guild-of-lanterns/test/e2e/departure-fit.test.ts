// The departure's top row carries the retreat rows, and the right column is the gambits alone. The member with the
// most rule slots must keep every row inside the column, with three retreat rows above it.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, selectMember, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(allLeaguesConqueredGuild());
});

test('six gambit rows stay inside the rules column while three retreat rows sit in the top row', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();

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

  // The retreat rows sit in the top row and may wrap to a second line, but the top row keeps them in.
  expect(el('#glBuildTop').contains(el('#glRetreat'))).toBe(true);
  expect(el('.build-side').contains(el('#glRetreat'))).toBe(false);
  for (let row = 1; row < 3; row++) el<HTMLButtonElement>('#glRetreat [data-role="add"]').click();
  expect(el('#glRetreat').querySelectorAll('.retreat-row')).toHaveLength(3);
  const top = el<HTMLElement>('#glBuildTop');
  const topBox = top.getBoundingClientRect();
  for (const row of el('#glRetreat').querySelectorAll<HTMLElement>('.retreat-row')) {
    const box = row.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(topBox.top - 0.5);
    expect(box.bottom).toBeLessThanOrEqual(topBox.bottom + 0.5);
  }
  noScroll(top, 'departure top row');

  noScroll(el<HTMLElement>('#glBuild'), 'dungeon departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});
