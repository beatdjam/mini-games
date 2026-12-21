// Opening an empty dive party whose ready members sit in another party explains how to move them in.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: [],
    seats: {},
    retreat: [{ when: { kind: 'never' } }],
  },
  {
    id: 'dive-party-2',
    destination: 'cave',
    members: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
    retreat: [{ when: { kind: 'never' } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

test('an empty party says its members are in another party and how to move them in', () => {
  showGuildTab('dungeons');
  const reason = t('reason.partyElsewhere', { party: t('guild.divePartyName', { n: 2 }) });
  const card = el<HTMLElement>('#glDungeons [data-party="dive-party-1"]');
  expect(card.querySelector('.disabled-reason')?.textContent).toBe(reason);

  el<HTMLButtonElement>('#glDungeons [data-party-edit="dive-party-1"]').click();
  expect(el<HTMLElement>('#glFightReason').textContent).toBe(reason);
});
