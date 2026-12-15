// Two remembered dive parties on the build screen: the chip of a member in the other party wears the other party's
// name, and a press moves the member from that party into this one with a one-line notice.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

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
    destination: 'forest',
    members: ['swordsman-2', 'mage-1'],
    seats: { 'swordsman-2': 1, 'mage-1': 5 },
    retreat: [{ when: { kind: 'never' } }],
  },
];
GUILD.downed = ['cleric-1'];

beforeAll(async () => {
  await bootPage(GUILD);
});

function pickedIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')].map(
    chip => chip.dataset.divePick ?? '',
  );
}

test('the party build marks other-party and unavailable chips, and a press moves the member with a notice', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-party-edit="dive-party-1"]').click();
  expect(pickedIds()).toEqual(['swordsman-1', 'archer-1']);

  const other = el<HTMLButtonElement>('#glDivePicks [data-dive-pick="swordsman-2"]');
  expect(other.querySelector('[data-mark="party"]')?.textContent).toBe(t('guild.divePartyName', { n: 2 }));
  expect(other.querySelector('[data-mark="party"]')).toBeTruthy();

  const downed = el<HTMLButtonElement>('#glDivePicks [data-dive-pick="cleric-1"]');
  expect(downed.disabled).toBe(true);
  expect(downed.classList.contains('unavailable')).toBe(true);
  expect(downed.querySelector('[data-mark="downed"]')?.textContent).toBe(t('guild.downed'));

  other.click();
  expect(pickedIds()).toContain('swordsman-2');
  expect(el('#glDivePicks .dive-picks-notice').textContent).toBe(
    t('guild.divePartyRemoved', { party: t('guild.divePartyName', { n: 2 }) }),
  );
  expect(
    el<HTMLButtonElement>('#glDivePicks [data-dive-pick="swordsman-2"]').querySelector('[data-mark="party"]'),
  ).toBeNull();
  const saved = loadGuildProgress();
  expect(saved.diveParties[1]?.members).not.toContain('swordsman-2');
  expect(saved.diveParties[0]?.members).toContain('swordsman-2');

  showGuildTab('roster');
  const card = el<HTMLElement>('#glRoster [data-roster-member="swordsman-1"]');
  expect(card.querySelector('[data-mark="diveParty"]')?.textContent).toBe(t('guild.divePartyName', { n: 1 }));
});
