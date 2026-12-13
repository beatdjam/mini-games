import { expect, test } from 'vitest';
import { CLASSES } from '../../src/data/classes.ts';
import { GAMBITS } from '../../src/data/gambits.ts';
import type { GrowthKind } from '../../src/data/growth.ts';
import { ROSTER } from '../../src/data/roster.ts';
import type { ClassKind, PartySlot } from '../../src/data/types.ts';
import { createBattle, partyBase } from '../../src/logic/battle.ts';
import { memberGrowthKind, memberLevel, memberRank, type GuildProgress } from '../../src/logic/arena.ts';
import { memberStats } from '../../src/logic/memberStats.ts';
import { freshGuild, fiveSlotGuild, noviceConqueredGuild } from '../fixtures.ts';
import { memberStatValues } from '../../src/ui/screens/roster.ts';

const CLASS_KINDS: readonly ClassKind[] = ['swordsman', 'archer', 'mage', 'cleric'];

function slotFor(classKind: ClassKind): PartySlot {
  return { classKind, row: classKind === 'swordsman' ? 'front' : 'back' };
}

// One match's ally at a level and rank, the way a match builds it.
function battleAlly(classKind: ClassKind, level: number, rank: number, growth: GrowthKind = 'normal') {
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    gambits: GAMBITS.jack,
    seed: 1,
    levels: [level],
    growth: [growth],
    party: [slotFor(classKind)],
    masteryRanks: [rank],
  });
  return run.allies[0]!;
}

test('the battle party starts from the shared values', () => {
  for (const classKind of CLASS_KINDS) {
    for (const level of [1, 2, 3, 5]) {
      const base = partyBase(level, undefined, [slotFor(classKind)])[0]!;
      const stats = memberStats(classKind, level);
      expect(base.maxHp).toBe(stats.maxHp);
      expect(base.maxMp).toBe(stats.maxMp);
      expect(base.maxSpirit).toBe(stats.maxSpirit);
      expect(base.atk).toBe(stats.atk);
      expect(base.def).toBe(stats.def);
      expect(base.speed).toBe(stats.speed);
      expect(base.attack).toBe(CLASSES[classKind].attack);
    }
  }
});

test('a match and the roster read the same numbers', () => {
  for (const classKind of CLASS_KINDS) {
    for (const level of [1, 3, 5]) {
      for (const rank of [1, 2, 4]) {
        const ally = battleAlly(classKind, level, rank);
        const stats = memberStats(classKind, level, rank);
        expect(stats.maxHp).toBe(ally.maxHp);
        expect(stats.maxMp).toBe(ally.maxMp);
        expect(stats.maxSpirit).toBe(ally.maxSpirit);
        expect(stats.atk).toBe(ally.atk);
        expect(stats.def).toBe(ally.def);
        expect(stats.speed).toBe(ally.speed);
      }
    }
  }
});

test('the card shows whole numbers rounded from the values a match uses', () => {
  const guilds: GuildProgress[] = [freshGuild(), noviceConqueredGuild(), fiveSlotGuild()];
  const members = Object.values(ROSTER);
  for (const arena of guilds) {
    for (const member of members.filter(member => arena.roster.includes(member.id))) {
      const rank = memberRank(arena, member.id);
      const ally = battleAlly(member.classKind, memberLevel(arena, member.id), rank, memberGrowthKind(member.id));
      const shown = memberStatValues(arena, member);
      expect(shown.hp).toBe(ally.maxHp);
      expect(shown.atk).toBe(Math.round(ally.atk));
      expect(shown.def).toBe(Math.round(ally.def));
      expect(shown.speed).toBe(Math.round(ally.speed));
      expect(shown.mp).toBe(ally.maxMp);
      expect(shown.spirit).toBe(ally.maxSpirit);
    }
  }
});

test('the card rounds only its own numbers and leaves the battle value as it was', () => {
  const guild = freshGuild();
  const archer = ROSTER['archer-1']!;
  const stats = memberStats(archer.classKind, memberLevel(guild, archer.id), memberRank(guild, archer.id));
  const shown = memberStatValues(guild, archer);
  expect(stats.atk).toBe(26.6);
  expect(shown.atk).toBe(27);
});
