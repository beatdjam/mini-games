import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { LEAGUE_RESCUE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

// A save the guild cannot follow: four members are ready and dive together, and the fifth waits stranded in the forest.
// The party wipes deep in the forest with seed 10, so nobody is left to send and the league pays the call.
const READY = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;
const GUILD = noviceConqueredGuild();
GUILD.arenaParty.members = [...READY];
// This rescue seed draws the stranded fifth downed; the league rescue brings everyone home treated.
GUILD.rescueSeed = 603;
GUILD.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
// The league charges for the four who fell: the stranded fifth comes home with the floor the party clears first.
const CHARGE = READY.length * DUNGEONS.forest.level * LEAGUE_RESCUE_TUNE.moneyPerMemberLevel;

beforeAll(async () => {
  await bootPage(GUILD);
});

test('a wipe that leaves the guild nobody to send brings the league, and the league brings its four home ready', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  // The default row turns back when an ally falls; this dive asks the party to go on.
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  await setSeed(10);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
  const notes = [...document.querySelectorAll('#glDiveResult .result-note')].map(note => note.textContent);
  expect(notes).toContain(t('dive.leagueRescueDebt', { n: CHARGE }));
  // The party is back at the guild, so the result names no stranded floor.
  expect(notes).not.toContain(
    t('dive.strandedNote', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
    }),
  );

  el<HTMLButtonElement>('#glGuildReturn').click();
  const money = el<HTMLElement>('#glGuildMoney');
  expect(money.textContent).toBe(t('dive.money', { n: -CHARGE }));
  expect(money.classList.contains('debt')).toBe(true);

  showGuildTab('roster');
  const cards = [...document.querySelectorAll<HTMLElement>('#glRoster [data-roster-member]')];
  expect(cards).toHaveLength(READY.length + 1);
  // The four the league fetched come home treated. The fifth came home with the party's own rescue, downed by the draw.
  for (const card of cards) {
    expect(card.classList.contains('downed')).toBe(card.dataset.rosterMember === 'swordsman-2');
  }
});
