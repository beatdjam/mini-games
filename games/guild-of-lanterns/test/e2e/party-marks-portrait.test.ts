// A phone held upright: the party chips with their party and state marks stay inside the build screen, and the notice
// after moving a member wraps inside it too.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
    retreat: [{ when: { kind: 'never' } }],
  },
  {
    id: 'dive-party-2',
    destination: 'cave',
    members: ['swordsman-2', 'mage-1'],
    seats: { 'swordsman-2': 1, 'mage-1': 5 },
    retreat: [{ when: { kind: 'never' } }],
  },
];
GUILD.stranded['cleric-1'] = { dungeon: 'forest', floor: 2, left: 1 };
GUILD.downed.push('archer-2');

beforeAll(async () => {
  await bootPage(GUILD, {}, { width: W, height: H });
});

test('the marked party chips and the removal notice stay inside the upright screen', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-party-edit="dive-party-1"]').click();

  for (const chip of document.querySelectorAll<HTMLElement>('#glDivePicks .dive-pick')) {
    chip.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = chip.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(chip.scrollWidth).toBeLessThanOrEqual(chip.clientWidth + 1);
    expect(chip.scrollHeight).toBeLessThanOrEqual(chip.clientHeight + 1);
  }

  el<HTMLButtonElement>('#glDivePicks [data-dive-pick="swordsman-2"]').click();
  const notice = el<HTMLElement>('#glDivePicks .dive-picks-notice');
  expect(notice.textContent).toBe(t('guild.divePartyRemoved', { party: t('guild.divePartyName', { n: 2 }) }));
  const noticeRect = notice.getBoundingClientRect();
  expect(noticeRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(noticeRect.right).toBeLessThanOrEqual(W + 0.5);
  expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth + 1);

  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
  const build = el<HTMLElement>('#glBuild');
  expect(build.scrollWidth).toBeLessThanOrEqual(build.clientWidth + 1);
});
