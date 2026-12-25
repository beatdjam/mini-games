// The free scout that gets a guild out of a dead end, and the ways a player could try to profit from it.
import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { SCOUT_TUNE } from '../../src/data/guild.ts';
import {
  dismissMember,
  freeScout,
  hireScout,
  readyMemberIds,
  retireMember,
  rosterCap,
  scoutCost,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { removeMember } from '../../src/logic/guild/roster.ts';
import { createGuildDive, withdrawGuildDive } from '../../src/logic/guildDive.ts';
import { receptionModel } from '../../src/ui/screens/reception.ts';
import { rosterCardModel, rosterDetailModel } from '../../src/ui/screens/roster.ts';
import { allLeaguesConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';

// A guild that lost everyone but the first `left` members.
function lostGuild(left: number, money: number): GuildProgress {
  const progress = noviceConqueredGuild();
  for (const id of progress.roster.slice(left)) removeMember(progress, id);
  progress.money = money;
  return progress;
}

function cheapestId(progress: GuildProgress): string {
  return [...progress.scouts].sort((a, b) => a.price - b.price)[0]!.id;
}

test('a guild left with one member and no money hires the cheapest scouts for free until it has three', () => {
  for (const money of [0, 5, -30]) {
    const progress = lostGuild(1, money);
    const first = cheapestId(progress);
    expect(freeScout(progress)?.id).toBe(first);
    const paid = progress.scouts.find(candidate => candidate.id !== first)!;
    expect(hireScout(progress, paid.id)).toBe(false);
    expect(hireScout(progress, first)).toBe(true);

    const second = cheapestId(progress);
    expect(freeScout(progress)?.id).toBe(second);
    expect(hireScout(progress, second)).toBe(true);
    expect(progress.money).toBe(money);
    expect(readyMemberIds(progress)).toHaveLength(SCOUT_TUNE.freeBelow);

    expect(freeScout(progress)).toBeNull();
    expect(hireScout(progress, progress.scouts[0]!.id)).toBe(false);
  }
});

test('no scout is free while the guild can pay for the cheapest one', () => {
  const progress = lostGuild(1, 0);
  const cheapest = progress.scouts.find(candidate => candidate.id === cheapestId(progress))!;
  progress.money = cheapest.price;
  expect(freeScout(progress)).toBeNull();
  expect(scoutCost(progress, cheapest)).toBe(cheapest.price);
  progress.money = cheapest.price - 1;
  expect(scoutCost(progress, cheapest)).toBe(0);
});

test('a stranded or downed member still counts, and a retired one does not', () => {
  const progress = lostGuild(3, 0);
  const [, second, third] = progress.roster;
  progress.stranded[second!] = { dungeon: 'forest', floor: 1, left: 3 };
  progress.downed.push(third!);
  progress.downedRest[third!] = 3;
  expect(freeScout(progress)).toBeNull();
  removeMember(progress, second!);
  expect(freeScout(progress)).not.toBeNull();

  const retired = lostGuild(3, 0);
  retired.retired.push(retired.roster[2]!);
  expect(freeScout(retired)).not.toBeNull();
});

test('an empty desk fills again when a lone member withdraws from a dive', () => {
  const progress = lostGuild(1, 0);
  progress.scouts = [];
  expect(freeScout(progress)).toBeNull();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: [...progress.roster],
    retreat: [{ when: { kind: 'never' } }],
  })!;
  withdrawGuildDive(progress, dive);
  progress.money = 0;
  expect(freeScout(progress)).not.toBeNull();
});

test('nobody is dismissed or retired to make room for a free scout', () => {
  for (const money of [0, 1000]) {
    const progress = allLeaguesConqueredGuild();
    for (const id of progress.roster.slice(4)) removeMember(progress, id);
    progress.money = money;
    for (const id of progress.roster) progress.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
    const [first, second, third] = progress.roster;
    progress.arenaParty.members = [first!, second!];
    expect(retireMember(progress, third!)).toBe(true);
    for (const id of progress.roster.filter(other => other !== third)) {
      expect(dismissMember(progress, id)).toBe(false);
      expect(retireMember(progress, id)).toBe(false);
      const card = rosterCardModel(progress, id);
      expect(card.dismiss).toMatchObject({ disabled: true, reason: t('reason.dismissTooFew', { n: 3 }) });
      expect(card.retire).toMatchObject({ disabled: true, reason: t('reason.retireTooFew', { n: 3 }) });
    }
    // A retired member was never one of the three, so it may still leave.
    expect(dismissMember(progress, third!)).toBe(true);
  }
});

test('the desk and the detail say the scout is free and why, and a full roster still refuses it', () => {
  const progress = lostGuild(1, -30);
  const id = cheapestId(progress);
  const note = t('guild.scoutFreeNote', { n: SCOUT_TUNE.freeBelow });
  for (const scout of receptionModel(progress).scouts) {
    const free = scout.id === id;
    expect(scout.hireable).toBe(free);
    expect(scout.freeNote).toBe(free ? note : null);
    expect(scout.price === 0).toBe(free);
    expect(scout.hireReason === null).toBe(free);
  }
  expect(rosterDetailModel(progress, id, null, 0)!.hire).toMatchObject({
    disabled: false,
    reason: null,
    freeNote: note,
  });

  for (let at = progress.roster.length; at < rosterCap(progress); at++) {
    progress.roster.push(`retired-${at}`);
    progress.retired.push(`retired-${at}`);
  }
  const full = receptionModel(progress).scouts.find(scout => scout.id === id)!;
  expect(full).toMatchObject({ hireable: false, freeNote: null });
  expect(full.hireReason).toBe(t('reason.rosterFull', { have: 8, cap: 8 }));
  expect(hireScout(progress, id)).toBe(false);
});
