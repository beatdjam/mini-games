// The guild a boss-view page test starts from: every league conquered, so the forest is open and the members carry
// the skills a boss dive needs. The party is the strong four, and their rules win the forest at the fixed seeds.
import type { GambitRule } from '../../src/data/gambits.ts';
import { normalizeFormation, normalizeGuildRules } from '../../src/logic/arena.ts';
import type { GuildProgress } from '../../src/logic/arena.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

export function forestLordGuild(bossDefeated = false): GuildProgress {
  const progress = allLeaguesConqueredGuild();
  progress.arenaParty.members = ['swordsman-3', 'swordsman-1', 'mage-2', 'archer-2'];
  progress.arenaParty.seats = {};
  normalizeFormation(progress);
  const rules: Record<string, GambitRule[]> = {
    'swordsman-3': [
      { when: { kind: 'enemyTargetingAlly' }, then: 'taunt' },
      { when: { kind: 'nearestEnemy' }, then: 'attack' },
    ],
    'swordsman-1': [
      { when: { kind: 'enemyTargetingAlly' }, then: 'taunt' },
      { when: { kind: 'lowestHpEnemy' }, then: 'heavyBlow' },
      { when: { kind: 'nearestEnemy' }, then: 'attack' },
    ],
    'mage-2': [{ when: { kind: 'nearestEnemy' }, then: 'windAttack' }],
    'archer-2': [
      { when: { kind: 'castingEnemy' }, then: 'interruptShot' },
      { when: { kind: 'lowestHpEnemy' }, then: 'aimedShot' },
      { when: { kind: 'nearestEnemy' }, then: 'attack' },
    ],
  };
  progress.rules = {};
  for (const id of progress.roster) progress.rules[id] = rules[id] ? [...rules[id]] : [];
  normalizeGuildRules(progress);
  progress.bosses = bossDefeated ? ['forestLord'] : [];
  return progress;
}
