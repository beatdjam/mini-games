import { expect, test } from 'vitest';
import {
  EQUIPMENT_ITEMS,
  equipmentItem,
  type EquipmentEffectKind,
  type EquipmentEffects,
  type EquipmentItem,
} from '../../src/data/equipment.ts';
import { type GambitRule } from '../../src/data/gambits.ts';
import { BATTLE_RULES } from '../../src/data/rules.ts';
import { TAUNT_TUNE } from '../../src/data/tune.ts';
import {
  buyItem,
  createGuildProgress,
  equipItem,
  memberEquipmentEffects,
  startArenaBattle,
} from '../../src/logic/arena.ts';
import { battleResult, createBattle, stepBattle } from '../../src/logic/battle.ts';
import { guildMembers } from '../../src/logic/guild/memberPool.ts';
import { createGuildDive, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import { hordeConqueredGuild, hordeLastMatchGuild } from '../fixtures.ts';

const NEVER = [{ when: { kind: 'never' } }] as const;
const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };
const GUARD_SELF: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'guard' };

// The battle is checked without variance or crit so the effect alone decides the change.
const FIXED_RULES = {
  ...BATTLE_RULES,
  crit: { ...BATTLE_RULES.crit, chance: 0 },
  tune: { ...BATTLE_RULES.tune, damageVarianceMin: 1, damageVarianceMax: 1 },
};

function item(id: string): EquipmentItem {
  const found = equipmentItem(id);
  if (!found) throw new Error(`missing equipment ${id}`);
  return found;
}

// Buy and equip an item on a member of a guild with the mid and late shop stock, and return the effects the
// equipped set gives the member.
function equippedEffects(id: string, memberId: string): EquipmentEffects {
  const progress = hordeConqueredGuild();
  progress.money = 10000;
  expect(memberEquipmentEffects(progress, memberId)).toEqual({});
  expect(buyItem(progress, id)).toBe(true);
  expect(memberEquipmentEffects(progress, memberId)).toEqual({});
  expect(equipItem(progress, memberId, id)).toBe(true);
  return memberEquipmentEffects(progress, memberId);
}

function archerDamage(enemyKind: 'harpy' | 'grunt', effects?: EquipmentEffects): number {
  const run = createBattle({
    enemies: [{ kind: enemyKind, row: 'back' }],
    seed: 1,
    level: 1,
    rules: FIXED_RULES,
    party: [{ classKind: 'archer', row: 'back', seat: 4 }],
    partyGambits: [[NEAREST]],
    effects: effects ? [effects] : undefined,
  });
  run.allies[0]!.gauge = run.tune.gaugeMax;
  run.enemies[0]!.gauge = 0;
  stepBattle(run);
  const event = run.events.find(entry => entry.actorId === 'archer-0' && entry.action === 'attack');
  return event?.targets[0]?.damage ?? 0;
}

function castGauge(classKind: 'mage' | 'cleric' | 'swordsman', effects?: EquipmentEffects): number {
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    rules: FIXED_RULES,
    party: [{ classKind, row: 'back', seat: 4 }],
    partyGambits: [[NEAREST]],
    effects: effects ? [effects] : undefined,
  });
  run.allies[0]!.gauge = 0;
  run.enemies[0]!.gauge = 0;
  stepBattle(run);
  return run.allies[0]!.gauge;
}

function tauntTimer(effects?: EquipmentEffects): number {
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    rules: FIXED_RULES,
    party: [{ classKind: 'swordsman', row: 'front', seat: 1 }],
    partyGambits: [[{ when: { kind: 'nearestEnemy' }, then: 'taunt' }]],
    effects: effects ? [effects] : undefined,
  });
  run.allies[0]!.gauge = run.tune.gaugeMax;
  run.enemies[0]!.gauge = 0;
  stepBattle(run);
  return run.allies[0]!.tauntTimer;
}

function enemyDamageOnGuarding(effects: EquipmentEffects | undefined, guarding: boolean): number {
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    rules: FIXED_RULES,
    party: [{ classKind: 'swordsman', row: 'front', seat: 1 }],
    partyGambits: [[NEAREST]],
    effects: effects ? [effects] : undefined,
  });
  const ally = run.allies[0]!;
  ally.guarding = guarding;
  ally.gauge = 0;
  run.enemies[0]!.gauge = run.tune.gaugeMax;
  const before = ally.hp;
  stepBattle(run);
  return before - ally.hp;
}

test('the shop has a mid and a late item for each of the four tactic effects, with a smaller stat bonus', () => {
  const kinds: readonly EquipmentEffectKind[] = ['flyingAim', 'fastCast', 'longTaunt', 'strongGuard'];
  expect(EQUIPMENT_ITEMS).toHaveLength(29);
  for (const kind of kinds) {
    const items = EQUIPMENT_ITEMS.filter(entry => entry.effect?.kind === kind);
    expect(items.map(entry => entry.shopCap).sort((a, b) => a - b)).toEqual([15, 30]);
    expect(items.every(entry => entry.price % 2 === 0)).toBe(true);
  }
  // The effect items carry smaller bonuses than the stat-only item of the same tier and slot.
  const midBow = item('galeBow');
  const statBow = item('yewBow');
  expect(midBow.bonus.atk! + midBow.bonus.speed!).toBeLessThan(statBow.bonus.atk! + statBow.bonus.speed!);
});

test('a flying-aim bow raises the archer hit on a flying enemy only while equipped and only against a flyer', () => {
  const effects = equippedEffects('galeBow', 'archer-1');
  expect(effects).toEqual({ flyingAim: item('galeBow').effect!.mul });
  const plainFlyer = archerDamage('harpy');
  const effectFlyer = archerDamage('harpy', effects);
  expect(effectFlyer).toBeGreaterThan(plainFlyer);
  // Against a grounded enemy the same attached effect changes nothing.
  expect(archerDamage('grunt', effects)).toBe(archerDamage('grunt'));
});

test('a cast-speed charm speeds the gauge of a mage and a cleric only while equipped', () => {
  const effects = equippedEffects('chantCharm', 'mage-1');
  expect(effects).toEqual({ fastCast: item('chantCharm').effect!.mul });
  for (const classKind of ['mage', 'cleric'] as const) {
    const plain = castGauge(classKind);
    const boosted = castGauge(classKind, effects);
    expect(boosted).toBeGreaterThan(plain);
    expect(boosted).toBeCloseTo(plain * item('chantCharm').effect!.mul);
  }
  // A swordsman does not cast, so the attached charm leaves its gauge alone.
  expect(castGauge('swordsman', effects)).toBe(castGauge('swordsman'));
});

test('a taunt charm extends the taunt time only while equipped', () => {
  const effects = equippedEffects('tauntCharm', 'swordsman-1');
  expect(effects).toEqual({ longTaunt: item('tauntCharm').effect!.mul });
  const plain = tauntTimer();
  expect(plain).toBe(TAUNT_TUNE.sec);
  expect(tauntTimer(effects)).toBeCloseTo(TAUNT_TUNE.sec * item('tauntCharm').effect!.mul);
});

test('a guard plate lowers the damage taken while guarding only while equipped', () => {
  const effects = equippedEffects('guardPlate', 'swordsman-1');
  expect(effects).toEqual({ strongGuard: item('guardPlate').effect!.mul });
  const plain = enemyDamageOnGuarding(undefined, true);
  const guarded = enemyDamageOnGuarding(effects, true);
  expect(guarded).toBeLessThan(plain);
  // Without guarding, the equipped plate does not change the hit.
  expect(enemyDamageOnGuarding(effects, false)).toBe(enemyDamageOnGuarding(undefined, false));
});

test('an equipped effect item reaches both an arena battle and a dive battle', () => {
  const arena = hordeConqueredGuild();
  arena.money = 10000;
  expect(buyItem(arena, 'galeBow')).toBe(true);
  expect(equipItem(arena, 'archer-1', 'galeBow')).toBe(true);
  const arenaRun = startArenaBattle(arena, 0, 1);
  const arenaArcher = arenaRun.allies.find(ally => ally.classKind === 'archer');
  expect(arenaArcher?.effects).toEqual({ flyingAim: item('galeBow').effect!.mul });

  const diveGuild = hordeConqueredGuild();
  diveGuild.money = 10000;
  expect(buyItem(diveGuild, 'galeBow')).toBe(true);
  expect(equipItem(diveGuild, 'archer-1', 'galeBow')).toBe(true);
  const dive = createGuildDive(diveGuild, {
    dungeon: 'forest',
    seed: 1,
    members: ['archer-1'],
    retreat: NEVER,
  })!;
  const diveRun = startGuildDiveBattle(diveGuild, dive);
  expect(diveRun.allies[0]?.effects).toEqual({ flyingAim: item('galeBow').effect!.mul });
});

// The best gambits found for the fixed seeds of the two flying matches, when every rule is open to the member.
// Seed set: guild seeds 1..20 and battle seeds 0..49, 1000 battles per column.
const SKY_BEST: Record<string, GambitRule[]> = {
  'swordsman-1': [GUARD_SELF, NEAREST, NEAREST, NEAREST],
  'archer-1': [
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'aimedShot' },
    NEAREST,
    NEAREST,
  ],
};
const GALE_BEST: Record<string, GambitRule[]> = {
  'swordsman-1': [
    { when: { kind: 'backRowEnemy' }, then: 'trip' },
    { when: { kind: 'nearestEnemy' }, then: 'trip' },
    { when: { kind: 'enemyTargetingSelf' }, then: 'trip' },
    { when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' },
  ],
  'swordsman-2': [{ when: { kind: 'enemyTargetingAlly' }, then: 'trip' }, GUARD_SELF, NEAREST, NEAREST],
  'archer-1': [
    { when: { kind: 'flyingEnemy' }, then: 'doubleShot' },
    { when: { kind: 'castingEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'aimedShot' },
    NEAREST,
  ],
  'mage-1': [
    { when: { kind: 'enemyWeakTo', element: 'fire' }, then: 'fireAttack' },
    { when: { kind: 'toughEnemy' }, then: 'fireAttack' },
    NEAREST,
    NEAREST,
  ],
};

const SEEDS = 50;

function withBow(progress: ReturnType<typeof createGuildProgress>, itemId: string): void {
  progress.money = 10000;
  progress.warehouse.push(itemId);
  if (!equipItem(progress, 'archer-1', itemId)) throw new Error(`could not equip ${itemId}`);
}

function winsFor(
  make: (guildSeed: number) => ReturnType<typeof createGuildProgress>,
  index: number,
  plan: Record<string, GambitRule[]>,
  itemId: string | null,
): number {
  let wins = 0;
  for (let guildSeed = 1; guildSeed <= 20; guildSeed++) {
    const progress = make(guildSeed);
    if (itemId) withBow(progress, itemId);
    const rules: Record<string, GambitRule[]> = {};
    for (const id of progress.arenaParty.members) rules[id] = plan[id] ?? [];
    for (let seed = 0; seed < SEEDS; seed++) {
      progress.rules = rules;
      const run = startArenaBattle(progress, index, seed);
      while (!run.done) stepBattle(run);
      if (battleResult(run).outcome === 'win') wins++;
    }
  }
  return wins;
}

test('the bow tactic items raise the best plan win rate in the flying matches sky and gale', () => {
  // Sky is too easy for the full starting party with this plan, so the party is the starting swordsman and
  // archer only; the magic user stays on the bench.
  const sky = winsFor(
    guildSeed => {
      const progress = createGuildProgress({ seed: guildSeed });
      progress.arenaParty.members = progress.arenaParty.members.filter(id => id !== 'mage-1');
      return progress;
    },
    1,
    SKY_BEST,
    null,
  );
  const skyMid = winsFor(
    guildSeed => {
      const progress = createGuildProgress({ seed: guildSeed });
      progress.arenaParty.members = progress.arenaParty.members.filter(id => id !== 'mage-1');
      return progress;
    },
    1,
    SKY_BEST,
    'galeBow',
  );
  const skyLate = winsFor(
    guildSeed => {
      const progress = createGuildProgress({ seed: guildSeed });
      progress.arenaParty.members = progress.arenaParty.members.filter(id => id !== 'mage-1');
      return progress;
    },
    1,
    SKY_BEST,
    'eagleBow',
  );
  expect(skyMid).toBeGreaterThan(sky);
  expect(skyLate).toBeGreaterThan(sky);

  // Gale is the horde league's last match at the guild cap of 10, with the drawn starting members.
  const gale = winsFor(
    guildSeed => {
      const progress = hordeLastMatchGuild();
      progress.members = guildMembers(guildSeed);
      return progress;
    },
    5,
    GALE_BEST,
    null,
  );
  const galeMid = winsFor(
    guildSeed => {
      const progress = hordeLastMatchGuild();
      progress.members = guildMembers(guildSeed);
      return progress;
    },
    5,
    GALE_BEST,
    'galeBow',
  );
  const galeLate = winsFor(
    guildSeed => {
      const progress = hordeLastMatchGuild();
      progress.members = guildMembers(guildSeed);
      return progress;
    },
    5,
    GALE_BEST,
    'eagleBow',
  );
  expect(galeMid).toBeGreaterThan(gale);
  expect(galeLate).toBeGreaterThan(gale);
  // Many sim battles: the suite runs in parallel, so this one gets more time than the default.
}, 30000);
