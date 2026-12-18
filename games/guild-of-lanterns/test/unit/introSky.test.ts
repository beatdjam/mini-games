import { expect, test } from 'vitest';
import type { GambitRule } from '../../src/data/gambits.ts';
import { createGuildProgress, startArenaBattle } from '../../src/logic/arena.ts';
import { battleResult, stepBattle } from '../../src/logic/battle.ts';

const SKY_INDEX = 1;

interface LineFix {
  member: string;
  rule: GambitRule;
}

const ONE_LINE_FIXES: readonly LineFix[] = [
  { member: 'archer-1', rule: { when: { kind: 'flyingEnemy' }, then: 'attack' } },
  { member: 'archer-1', rule: { when: { kind: 'backRowEnemy' }, then: 'attack' } },
  { member: 'mage-1', rule: { when: { kind: 'backRowEnemy' }, then: 'fireAttack' } },
];

function skyOutcome(guildSeed: number, battleSeed: number, fix: LineFix | null) {
  const progress = createGuildProgress({ seed: guildSeed });
  if (fix) {
    const rules = progress.rules[fix.member] ?? [];
    progress.rules[fix.member] = [fix.rule, ...rules.slice(0, Math.max(0, rules.length - 1))];
  }
  const run = startArenaBattle(progress, SKY_INDEX, battleSeed);
  while (!run.done) stepBattle(run);
  return battleResult(run).outcome;
}

test('the opening plan loses the novice sky match on fixed seeds, and one added line wins', () => {
  for (const [guildSeed, battleSeed] of [
    [0, 0],
    [1, 1],
    [2, 3],
  ] as const) {
    expect(skyOutcome(guildSeed, battleSeed, null)).toBe('lose');
    for (const fix of ONE_LINE_FIXES) expect(skyOutcome(guildSeed, battleSeed, fix)).toBe('win');
  }
});
