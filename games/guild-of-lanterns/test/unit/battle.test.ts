import { expect, test } from 'vitest';
import {
  GAMBITS,
  type ActionKind,
  type GambitCondition,
  type GambitRule,
  type GambitSet,
} from '../../src/data/gambits.ts';
import { BATTLE_RULES } from '../../src/data/rules.ts';
import { AOE_TUNE, CLERIC_TUNE, CRIT_TUNE, SLOW_TUNE, TRIP_TUNE } from '../../src/data/tune.ts';
import type { EncounterId, EnemySpawn, PartySlot, Row } from '../../src/data/types.ts';
import {
  aoeShare,
  createBattle,
  runBattle,
  stepBattle,
  type BattleEvent,
  type BattleRun,
  type HitEffect,
} from '../../src/logic/battle.ts';
import { emptyTally, tallyInto } from '../../src/logic/tally.ts';

test('the same seed and settings give the same battle', () => {
  const options = { encounter: 'mixed', seed: 123, level: 1, gambits: GAMBITS.jack } as const;
  const first = runBattle(options);
  const second = runBattle(options);
  expect(second).toEqual(first);
});

test('another seed gives the battle its own draws', () => {
  const first = runBattle({ encounter: 'sky', seed: 1, level: 1, gambits: GAMBITS.jack });
  const second = runBattle({ encounter: 'sky', seed: 2, level: 1, gambits: GAMBITS.jack });
  expect(second).not.toEqual(first);
});

// The first target of the given actor's first action, with the same rule in every party slot.
function firstEffect(
  encounter: EncounterId,
  when: GambitCondition,
  action: ActionKind,
  actorPrefix: string,
): HitEffect | null {
  const rule: GambitRule = { when, then: action };
  const run = createBattle({ encounter, seed: 1, level: 1, partyGambits: [[rule], [rule], [rule], [rule]] });
  while (!run.done) {
    stepBattle(run);
    for (const event of run.events) {
      if (!event.actorId.startsWith(actorPrefix)) continue;
      return event.targets[0]?.effect ?? null;
    }
  }
  return null;
}

test('an archer hit on a flying enemy is strong', () => {
  expect(firstEffect('sky', { kind: 'flyingEnemy' }, 'attack', 'archer')).toBe('strong');
});

test('a physical hit on a tough enemy is weak', () => {
  expect(firstEffect('sky', { kind: 'toughEnemy' }, 'attack', 'swordsman')).toBe('weak');
});

test('a melee rule aimed at an airborne flyer is passed over', () => {
  const rule: GambitRule = { when: { kind: 'flyingEnemy' }, then: 'attack' };
  const run = createBattle({
    encounter: 'sky',
    seed: 1,
    level: 1,
    partyGambits: [[rule], [rule], [rule], [rule]],
  });
  // The golem is the only front enemy until a harpy is put there; even then it is up in the air.
  for (const enemy of run.enemies) if (enemy.enemyKind === 'harpy') enemy.row = 'front';
  const event = firstActorEvent(run, 'swordsman-0');
  expect(event?.action).toBe('attack');
  expect(event?.targets[0]?.effect).not.toBe('blocked');
});

test('a melee is blocked while a flyer is up and lands once it comes down', () => {
  const run = createBattle({
    enemies: [{ kind: 'harpy', row: 'front' }],
    seed: 7,
    level: 1,
    party: [{ classKind: 'swordsman', row: 'front', seat: 1 }],
    partyGambits: [[NEAREST]],
  });
  // The harpy starts in the air, so no target is in reach and the fixed last row has nobody to attack.
  const first = firstActorEvent(run, 'swordsman-0');
  expect(first?.action).toBe('attack');
  expect(first?.rule).toBe(null);
  expect(first?.targets).toHaveLength(0);
  expect(run.enemies[0].airborne).toBe(true);

  // It comes down on its own; the next swing, made while it is down, hits.
  while (!run.done && run.enemies[0].airborne) stepBattle(run);
  expect(run.enemies[0].airborne).toBe(false);
  run.allies[0].gauge = run.tune.gaugeMax;
  run.enemies[0].gauge = 0;
  stepBattle(run);
  const landed = run.events.find(event => event.actorId === 'swordsman-0' && event.action === 'attack');
  expect(landed?.targets[0]?.effect).not.toBe('blocked');
  expect(landed?.targets[0]?.damage).toBeGreaterThan(0);
});

const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };

// The archer slot shoots twice; the other slots only guard, so nothing else touches the enemies.
const HOLD: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'guard' };

function firstDoubleShot(hps: number[]): { event: BattleEvent; run: BattleRun } {
  const enemies: EnemySpawn[] = hps.map(() => ({ kind: 'grunt', row: 'front' }));
  const rule: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'doubleShot' };
  const run = createBattle({ enemies, seed: 1, level: 1, partyGambits: [[HOLD], [HOLD], [rule], [HOLD]] });
  run.enemies.forEach((enemy, i) => (enemy.hp = hps[i] ?? enemy.hp));
  while (!run.done) {
    stepBattle(run);
    const event = run.events.find(item => item.actorId === 'archer-2');
    if (event) return { event, run };
  }
  throw new Error('the archer never acted');
}

test('the area hit splits its total across the enemies it reaches', () => {
  expect(aoeShare(1)).toBe(AOE_TUNE.maxShare);
  expect(aoeShare(2)).toBe(AOE_TUNE.maxShare);
  expect(aoeShare(6) * 6).toBeCloseTo(AOE_TUNE.total);
  expect(aoeShare(6)).toBeLessThan(aoeShare(2));
  expect(aoeShare(100)).toBe(AOE_TUNE.minShare);
});

// The mage's first hit with no variance and no crit, so the action alone decides the damage.
function mageDamage(action: ActionKind, enemyCount: number): number {
  const rule: GambitRule = { when: { kind: 'nearestEnemy' }, then: action };
  const rules = {
    ...BATTLE_RULES,
    crit: { ...CRIT_TUNE, chance: 0 },
    tune: { ...BATTLE_RULES.tune, damageVarianceMin: 1, damageVarianceMax: 1 },
  };
  const enemies = Array.from({ length: enemyCount }, () => ({ kind: 'grunt' as const, row: 'front' as const }));
  const run = createBattle({
    enemies,
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST], [rule]],
    rules,
  });
  for (const ally of run.allies) ally.gauge = ally.id === 'mage-3' ? run.tune.gaugeMax : 0;
  for (const enemy of run.enemies) enemy.gauge = 0;
  stepBattle(run);
  const event = run.events.find(item => item.actorId === 'mage-3' && item.action === action);
  return event?.targets.reduce((sum, target) => sum + target.damage, 0) ?? 0;
}

test('an area hit on one enemy is weaker than a plain hit', () => {
  expect(mageDamage('aoe', 1)).toBeLessThan(mageDamage('attack', 1));
});

test('an area hit on six enemies deals more in all than a plain hit', () => {
  expect(mageDamage('aoe', 6)).toBeGreaterThan(mageDamage('attack', 6));
});

test('an area hit without enough MP is passed over and the plain attack holds no row', () => {
  const AREA: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'aoe' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST], [AREA]],
  });
  run.allies[3].mp = 0;
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'mage-3') ?? null;
  }
  expect(event?.action).toBe('attack');
  expect(event?.rule).toBe(null);
  expect(run.allies[3].mp).toBe(0);
});

test('a spirit skill the character cannot pay for is passed over and its chip stays empty', () => {
  const TAUNT: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'taunt' };
  const GUARD: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'guard' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[TAUNT, GUARD], [NEAREST], [NEAREST], [NEAREST]],
  });
  run.allies[0].spirit = 0;
  const tally = emptyTally([2, 1, 1, 1]);
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    tallyInto(tally, run.events);
    event = run.events.find(item => item.actorId === 'swordsman-0') ?? null;
  }
  expect(event?.action).toBe('guard');
  expect(event?.rule).toBe(1);
  expect(tally.hits[0]).toEqual([0, 1]);
});

function firstActorEvent(run: BattleRun, prefix: string): BattleEvent | null {
  while (!run.done) {
    stepBattle(run);
    const event = run.events.find(item => item.actorId.startsWith(prefix));
    if (event) return event;
  }
  return null;
}

test('a swordsman in the back row reaches no enemy', () => {
  const rules = [[NEAREST], [NEAREST], [NEAREST], [NEAREST]];
  const run = createBattle({ encounter: 'field', seed: 1, level: 1, partyGambits: rules });
  run.allies[0].row = 'back';
  const event = firstActorEvent(run, 'swordsman-0');
  // No enemy is in the reach of a back-row swordsman, so the nearest-enemy row is passed over and the fixed last row
  // finds no one to attack.
  expect(event?.rule).toBe(null);
  expect(event?.fallback).toBe(true);
  expect(event?.targets).toHaveLength(0);
});

test('the fixed last row does what it is set to when no rule holds', () => {
  const rules: GambitRule[][] = [[NEAREST], [NEAREST], [NEAREST], [NEAREST]];
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: rules,
    fallbacks: ['guard', 'attack', 'attack', 'attack'],
  });
  run.allies[0].row = 'back';
  const event = firstActorEvent(run, 'swordsman-0');
  expect(event?.action).toBe('guard');
  expect(event?.fallback).toBe(true);
  expect(run.allies[0].guarding).toBe(true);
});

function firstArcherHit(row: Row): { damage: number; effect: HitEffect | undefined } {
  const rules = [[NEAREST], [NEAREST], [NEAREST], [NEAREST]];
  // A higher level keeps the rounding from hiding the small front-row share.
  const run = createBattle({ encounter: 'field', seed: 1, level: 5, partyGambits: rules });
  run.allies[2].row = row;
  const event = firstActorEvent(run, 'archer');
  return { damage: event?.targets[0]?.damage ?? 0, effect: event?.targets[0]?.effect };
}

test('an archer in the front row hits for less', () => {
  const back = firstArcherHit('back');
  const front = firstArcherHit('front');
  expect(front.effect).toBe('weak');
  expect(front.damage).toBeLessThan(back.damage);
});

test('the back row steps forward when the front row falls', () => {
  const run = createBattle({ encounter: 'sky', seed: 1, level: 1, gambits: GAMBITS.naive });
  for (const enemy of run.enemies) {
    if (enemy.row !== 'front') continue;
    enemy.hp = 0;
    enemy.alive = false;
  }
  // The first step has no action yet: only the push moves anyone.
  stepBattle(run);
  const living = run.enemies.filter(enemy => enemy.alive);
  expect(living.length).toBeGreaterThan(0);
  expect(living.every(enemy => enemy.row === 'front')).toBe(true);
  expect(run.events.filter(event => event.action === 'pushFront')).toHaveLength(living.length);
});

const PUSH_PARTY: readonly PartySlot[] = [
  { classKind: 'swordsman', row: 'front', seat: 1 },
  { classKind: 'archer', row: 'back', seat: 4 },
  { classKind: 'mage', row: 'back', seat: 6 },
];

test('a fallen front row moves the back members to the front seats in their columns', () => {
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    party: PUSH_PARTY,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST]],
  });
  run.allies[0].hp = 0;
  run.allies[0].alive = false;
  stepBattle(run);
  expect(run.allies[1].seat).toBe(1);
  expect(run.allies[2].seat).toBe(3);
  const pushes = run.events.filter(event => event.action === 'pushFront');
  expect(pushes.map(event => [event.actorId, event.fromSeat, event.toSeat])).toEqual([
    ['archer-1', 4, 1],
    ['mage-2', 6, 3],
  ]);
});

test('an enemy aims at the ally in the smaller seat after a push', () => {
  // The array order is not the seat order, so the smaller current seat has to win.
  const party: readonly PartySlot[] = [
    { classKind: 'swordsman', row: 'front', seat: 1 },
    { classKind: 'mage', row: 'back', seat: 6 },
    { classKind: 'archer', row: 'back', seat: 4 },
  ];
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    party,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST]],
  });
  run.allies[0].hp = 0;
  run.allies[0].alive = false;
  run.enemies[0].gauge = run.tune.gaugeMax;
  let attack: BattleEvent | null = null;
  while (!run.done && !attack) {
    stepBattle(run);
    attack = run.events.find(event => event.action === 'enemyAttack') ?? null;
  }
  // The archer moved from seat 4 to seat 1; the mage moved from 6 to 3.
  expect(run.allies[2].seat).toBe(1);
  expect(run.allies[1].seat).toBe(3);
  expect(attack?.targets[0]?.id).toBe('archer-2');
});

test('a covering swordsman takes the hit aimed at the ally its rule names', () => {
  const COVER: GambitRule = { when: { kind: 'allyHpBelow', pct: 60 }, then: 'coverFront' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [COVER], [NEAREST], [NEAREST]],
  });
  // The first swordsman is the weakest front ally the enemy aims at; the second one covers it.
  run.allies[0].hp = 20;
  let covered = false;
  while (!run.done && !covered) {
    stepBattle(run);
    covered = run.events.some(event => event.action === 'enemyAttack' && event.targets[0]?.id === 'swordsman-1');
  }
  expect(covered).toBe(true);
});

test('a critical hit doubles the damage and marks the event', () => {
  const firstHit = (crit: boolean): { damage: number; crit: boolean } | null => {
    const rules = { ...BATTLE_RULES, crit: { ...CRIT_TUNE, chance: crit ? 1 : 0 } };
    const run = createBattle({ encounter: 'field', seed: 1, level: 5, gambits: GAMBITS.naive, rules });
    while (!run.done) {
      stepBattle(run);
      for (const event of run.events) {
        const target = event.targets[0];
        if (target && target.damage > 0 && target.effect !== 'blocked')
          return { damage: target.damage, crit: target.crit };
      }
    }
    return null;
  };
  const plain = firstHit(false);
  const critical = firstHit(true);
  expect(plain?.crit).toBe(false);
  expect(critical?.crit).toBe(true);
  const doubled = (plain?.damage ?? 0) * CRIT_TUNE.mul;
  expect(Math.abs((critical?.damage ?? 0) - doubled)).toBeLessThanOrEqual(1);
});

test('a fire skill is strong on a wind enemy', () => {
  expect(firstEffect('gale', { kind: 'enemyWeakTo', element: 'fire' }, 'fireAttack', 'mage')).toBe('strong');
});

test('a heavy blow spends spirit and takes back gauge', () => {
  const rule: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'heavyBlow' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[rule], [NEAREST], [NEAREST], [NEAREST]],
  });
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'swordsman-0') ?? null;
  }
  expect(event?.action).toBe('heavyBlow');
  expect(run.allies[0].spirit).toBeLessThan(run.allies[0].maxSpirit);
  expect(run.allies[0].gauge).toBeLessThan(0);
});

test('an aimed shot hits a flying enemy hard', () => {
  const rule: GambitRule = { when: { kind: 'flyingEnemy' }, then: 'aimedShot' };
  const run = createBattle({
    encounter: 'sky',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [rule], [NEAREST]],
  });
  run.allies[2].row = 'front';
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'archer-2') ?? null;
  }
  expect(event?.action).toBe('aimedShot');
  expect(event?.targets[0]?.effect).toBe('strong');
});

test('the second shot of a double shot goes to the living enemy with the lowest HP', () => {
  const { event } = firstDoubleShot([60, 20]);
  expect(event.action).toBe('doubleShot');
  expect(event.targets.map(item => item.id)).toEqual(['grunt-0', 'grunt-1']);
});

test('the second shot goes to another enemy even when the chosen one has the lowest HP', () => {
  const { event } = firstDoubleShot([60, 70]);
  expect(event.targets.map(item => item.id)).toEqual(['grunt-0', 'grunt-1']);
});

test('a double shot that kills the chosen one sends the second shot to the next enemy', () => {
  const { event } = firstDoubleShot([1, 82]);
  expect(event.targets.map(item => item.id)).toEqual(['grunt-0', 'grunt-1']);
  expect(event.targets[0]?.damage).toBeGreaterThan(0);
});

test('a double shot on the last enemy hits it with both shots', () => {
  const { event } = firstDoubleShot([82]);
  expect(event.targets.map(item => item.id)).toEqual(['grunt-0', 'grunt-0']);
});

test('a taunt pulls the chosen enemy aim to the swordsman', () => {
  const TAUNT: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'taunt' };
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [TAUNT], [NEAREST], [NEAREST]],
  });
  // The taunter stands in the second front seat; without the pull the grunt would hit the first front swordsman.
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.action === 'enemyAttack' && item.actorId.startsWith('grunt')) ?? null;
  }
  expect(event?.targets[0]?.id).toBe('swordsman-1');
});

test('an enemy that aimed at the character before its last action no longer counts as aiming at it', () => {
  const GUARDED: GambitRule = { when: { kind: 'enemyTargetingSelf' }, then: 'attack' };
  const run = createBattle({
    enemies: [{ kind: 'golem', row: 'front' }],
    seed: 1,
    level: 1,
    party: [{ classKind: 'swordsman', row: 'front', seat: 1 }],
    partyGambits: [[GUARDED]],
    fallbacks: ['guard'],
  });
  const [swordsman] = run.allies;
  const [golem] = run.enemies;
  const act = (actor: typeof swordsman): string | undefined => {
    swordsman!.gauge = 0;
    golem!.gauge = 0;
    actor!.gauge = run.tune.gaugeMax;
    stepBattle(run);
    return run.events.find(event => event.actorId === actor!.id)?.action;
  };
  expect(act(swordsman)).toBe('guard');
  act(golem);
  expect(golem!.aimTarget).toBe(swordsman);
  expect(act(swordsman)).toBe('attack');
  // The golem has not acted since, so its aim is older than the swordsman's last action.
  expect(act(swordsman)).toBe('guard');
  act(golem);
  expect(act(swordsman)).toBe('attack');
});

test('an enemy that aimed at an ally before the last action no longer counts as aiming at that ally', () => {
  const run = createBattle({
    enemies: [{ kind: 'golem', row: 'front' }],
    seed: 1,
    level: 1,
    party: [
      { classKind: 'swordsman', row: 'front', seat: 1 },
      { classKind: 'swordsman', row: 'front', seat: 2 },
    ],
    partyGambits: [[NEAREST], [{ when: { kind: 'enemyTargetingAlly' }, then: 'attack' }]],
    fallbacks: ['guard', 'guard'],
  });
  const [front, watcher] = run.allies;
  const [golem] = run.enemies;
  const act = (actor: typeof front): string | undefined => {
    for (const other of [front, watcher, golem]) other!.gauge = 0;
    actor!.gauge = run.tune.gaugeMax;
    stepBattle(run);
    return run.events.find(event => event.actorId === actor!.id)?.action;
  };
  act(golem);
  expect(golem!.aimTarget).toBe(front);
  expect(act(watcher)).toBe('attack');
  // The golem has not acted since, so its aim is older than the watcher's last action.
  expect(act(watcher)).toBe('guard');
});

test('a taunt of an enemy aiming at an ally pulls only that enemy', () => {
  const TAUNT_ALLY: GambitRule = { when: { kind: 'enemyTargetingAlly' }, then: 'taunt' };
  const run = createBattle({
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
    ],
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [TAUNT_ALLY], [NEAREST], [NEAREST]],
  });
  // Both grunts aim at the first swordsman, so each one is an enemy aiming at an ally of the second swordsman.
  for (const ally of run.allies) ally.gauge = 0;
  for (const enemy of run.enemies) enemy.gauge = run.tune.gaugeMax;
  stepBattle(run);
  expect(run.enemies.every(enemy => enemy.aimTarget === run.allies[0])).toBe(true);

  // The second swordsman taunts the first grunt.
  for (const ally of run.allies) ally.gauge = 0;
  run.allies[1].gauge = run.tune.gaugeMax;
  for (const enemy of run.enemies) enemy.gauge = 0;
  stepBattle(run);
  expect(run.events.some(item => item.actorId === 'swordsman-1' && item.action === 'taunt')).toBe(true);
  expect(run.allies[1].tauntTargetId).toBe(run.enemies[0].id);

  // The taunted grunt turns to the taunter.
  for (const ally of run.allies) ally.gauge = 0;
  run.enemies[0].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const pulled = run.events.find(item => item.actorId === run.enemies[0].id && item.action === 'enemyAttack');
  expect(pulled?.targets[0]?.id).toBe('swordsman-1');

  // The other grunt keeps its aim on the first swordsman.
  for (const ally of run.allies) ally.gauge = 0;
  run.enemies[0].gauge = 0;
  run.enemies[1].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const kept = run.events.find(item => item.actorId === run.enemies[1].id && item.action === 'enemyAttack');
  expect(kept?.targets[0]?.id).toBe('swordsman-0');
});

test('the mage heals the ally its condition picks with the small heal', () => {
  const MEND: GambitRule = { when: { kind: 'allyHpBelow', pct: 30 }, then: 'mend' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 5,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST], [MEND]],
  });
  run.allies[0].hp = 10;
  // Let the mage act first so no enemy hit moves the lowest ally before it heals.
  for (const ally of run.allies) ally.gauge = ally.id === 'mage-3' ? run.tune.gaugeMax : 0;
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'mage-3' && item.action === 'mend') ?? null;
  }
  expect(event).toBeTruthy();
  expect(event?.targets[0]?.id).toBe('swordsman-0');
  expect(event?.targets[0]?.heal).toBeGreaterThan(0);
});

const HEALER_INTERRUPT: GambitRule = { when: { kind: 'healerEnemy' }, then: 'interruptShot' };

const CLERIC_PARTY: readonly PartySlot[] = [
  { classKind: 'swordsman', row: 'front', seat: 1 },
  { classKind: 'cleric', row: 'back', seat: 4 },
];

test('the cleric heals the ally its condition picks', () => {
  const HEAL: GambitRule = { when: { kind: 'allyHpBelow', pct: 60 }, then: 'heal' };
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 5,
    party: CLERIC_PARTY,
    partyGambits: [[NEAREST], [HEAL]],
  });
  run.allies[0].hp = 10;
  for (const ally of run.allies) ally.gauge = ally.id === 'cleric-1' ? run.tune.gaugeMax : 0;
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'cleric-1' && item.action === 'heal') ?? null;
  }
  expect(event?.targets[0]?.id).toBe('swordsman-0');
  expect(event?.targets[0]?.heal).toBeGreaterThan(0);
  expect(run.allies[1].mp).toBe(run.allies[1].maxMp - CLERIC_TUNE.healMpCost);
});

test('the guarding prayer leaves the chosen ally warded', () => {
  const PRAYER: GambitRule = { when: { kind: 'allyHpBelow', pct: 100 }, then: 'prayer' };
  const run = createBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 1,
    level: 5,
    party: CLERIC_PARTY,
    partyGambits: [[NEAREST], [PRAYER]],
  });
  run.allies[0].hp = 10;
  for (const ally of run.allies) ally.gauge = ally.id === 'cleric-1' ? run.tune.gaugeMax : 0;
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'cleric-1' && item.action === 'prayer') ?? null;
  }
  expect(event?.targets[0]?.id).toBe('swordsman-0');
  expect(run.allies[0].wardTimer).toBeGreaterThan(0);
  expect(run.allies[1].mp).toBe(run.allies[1].maxMp - CLERIC_TUNE.wardMpCost);
});

test('the cleric plain attack carries light', () => {
  const run = createBattle({
    enemies: [{ kind: 'undead', row: 'front' }],
    seed: 1,
    level: 1,
    party: CLERIC_PARTY,
    partyGambits: [[NEAREST], [NEAREST]],
  });
  run.allies[1].gauge = run.tune.gaugeMax;
  const event = firstActorEvent(run, 'cleric');
  expect(event?.action).toBe('attack');
  expect(event?.targets[0]?.effect).toBe('strong');
});

test('the cleansing light spends MP and is strong on the dark', () => {
  const PURIFY: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'purify' };
  const run = createBattle({
    enemies: [{ kind: 'undead', row: 'front' }],
    seed: 1,
    level: 1,
    party: CLERIC_PARTY,
    partyGambits: [[NEAREST], [PURIFY]],
  });
  run.allies[1].gauge = run.tune.gaugeMax;
  const event = firstActorEvent(run, 'cleric');
  expect(event?.action).toBe('purify');
  expect(event?.targets[0]?.effect).toBe('strong');
  expect(run.allies[1].mp).toBe(run.allies[1].maxMp - CLERIC_TUNE.purifyMpCost);
});

test('the healer enemy -> interrupting shot stops the shaman cast', () => {
  const run = createBattle({
    encounter: 'pack',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [HEALER_INTERRUPT, NEAREST], [NEAREST]],
  });
  // Start one shaman casting, and let the archer act next.
  const caster = run.enemies[0];
  caster.casting = true;
  caster.castKind = 'cast';
  caster.castAction = 'heal';
  caster.castRemain = run.tune.castSec;
  caster.castTotal = run.tune.castSec;
  caster.castTargetId = 'wolf-4';
  caster.gauge = 0;
  for (const ally of run.allies) ally.gauge = 0;
  run.allies[2].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const event = run.events.find(item => item.action === 'interruptShot') ?? null;
  expect(event?.interrupted).toBe(true);
  expect(event?.targets[0]?.id).toBe(caster.id);
  expect(run.allies[2].interrupts).toBe(1);
  expect(caster.casting).toBe(false);
  // The shot empties the gauge; the same step then adds the shaman's small fill for the first time.
  expect(caster.gauge).toBeLessThan(caster.speed * run.tune.dt + 0.001);
});

test('a fixed seed has the interrupting shot stop the storm cast', () => {
  const INTERRUPT: GambitRule = { when: { kind: 'castingEnemy' }, then: 'interruptShot' };
  const run = createBattle({
    encounter: 'gale',
    seed: 0,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [INTERRUPT, NEAREST], [NEAREST]],
  });
  let castSeen = false;
  let shot: BattleEvent | null = null;
  while (!run.done && !shot) {
    stepBattle(run);
    if (run.events.some(item => item.action === 'casting' && item.actorId.startsWith('storm'))) castSeen = true;
    shot = run.events.find(item => item.action === 'interruptShot' && item.interrupted) ?? null;
  }
  expect(castSeen).toBe(true);
  expect(shot?.actorId).toBe('archer-2');
  expect(shot?.targets[0]?.id).toBe('storm-0');
  expect(shot?.interruptedCast).toBe('area');
  const caster = run.enemies.find(enemy => enemy.id === 'storm-0');
  expect(caster?.casting).toBe(false);
  expect(run.allies.find(ally => ally.id === 'archer-2')?.interrupts).toBe(1);
});

test('a taunt takes the brute charge from the front swordsman', () => {
  const TAUNT: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'taunt' };
  const run = createBattle({
    encounter: 'brute',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [TAUNT], [NEAREST], [NEAREST]],
  });
  let charged = false;
  let hit: BattleEvent | null = null;
  while (!run.done && !hit) {
    stepBattle(run);
    if (run.events.some(item => item.action === 'casting' && item.actorId.startsWith('brute'))) charged = true;
    hit =
      run.events.find(
        item =>
          item.action === 'enemyAttack' &&
          item.actorId.startsWith('brute') &&
          item.targets[0]?.id === 'swordsman-1' &&
          (item.targets[0]?.damage ?? 0) > 0,
      ) ?? null;
  }
  expect(charged).toBe(true);
  expect(hit).toBeTruthy();
});

test('a trip and a slow arrow both push the next enemy action later', () => {
  const trip = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[{ when: { kind: 'nearestEnemy' }, then: 'trip' }], [NEAREST], [NEAREST], [NEAREST]],
  });
  const slow = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [{ when: { kind: 'nearestEnemy' }, then: 'slowArrow' }], [NEAREST]],
  });
  const plain = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST], [NEAREST]],
  });
  for (const run of [trip, slow, plain]) {
    run.allies[0].gauge = run.allies[0].id === 'swordsman-0' ? run.tune.gaugeMax : 0;
    run.allies[2].gauge = run.allies[2].id === 'archer-2' ? run.tune.gaugeMax : 0;
    run.enemies[0].gauge = 20;
  }
  stepBattle(plain);
  stepBattle(trip);
  stepBattle(slow);
  expect(plain.enemies[0].gauge - trip.enemies[0].gauge).toBeCloseTo(TRIP_TUNE.gaugeLoss, 5);
  const slowedId = slow.events.find(event => event.action === 'slowArrow')?.targets[0]?.id;
  const slowed = slow.enemies.find(enemy => enemy.id === slowedId);
  const unslowed = plain.enemies.find(enemy => enemy.id === slowedId);
  expect(slowed?.slowTimer).toBe(SLOW_TUNE.sec);
  expect((slowed?.gauge ?? 0) < (unslowed?.gauge ?? 0)).toBe(true);
  expect((unslowed?.gauge ?? 0) - (slowed?.gauge ?? 0)).toBeCloseTo(
    (unslowed?.speed ?? 0) * plain.tune.gaugePerSpeed * plain.tune.dt * (1 - SLOW_TUNE.gaugeMul),
    5,
  );
});

test('the last living front ally cannot step back', () => {
  const BACK: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'moveBack' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[BACK], [BACK], [BACK], [BACK]],
  });
  // The first swordsman is the only living character in the front row.
  run.allies[1].hp = 0;
  run.allies[1].alive = false;
  let blocked = false;
  while (!run.done && !blocked) {
    stepBattle(run);
    blocked = run.events.some(event => event.action === 'moveBlocked' && event.actorId === 'swordsman-0');
  }
  expect(blocked).toBe(true);
  expect(run.allies[0].alive).toBe(true);
  expect(run.allies[0].row).toBe('front');
});

test('a sniper targets the back-row ally with the lowest HP share, not the weakest in the front', () => {
  const run = createBattle({
    enemies: [{ kind: 'sniper', row: 'back' }],
    seed: 1,
    level: 1,
    partyGambits: [[HOLD], [HOLD], [HOLD], [HOLD]],
  });
  const byId = (id: string) => run.allies.find(ally => ally.id === id)!;
  byId('swordsman-0').hp = 20; // 20/110: the lowest share overall, but in the front row
  byId('archer-2').hp = 30; // 30/80 = 0.375: the lower share in the back row
  byId('mage-3').hp = 28; // 28/70 = 0.4: fewer HP, but a higher share
  for (const ally of run.allies) ally.gauge = 0;
  run.enemies[0].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const attack = run.events.find(event => event.action === 'enemyAttack' && event.actorId === 'sniper-0');
  expect(attack?.targets[0]?.id).toBe('archer-2');
});

test('a sniper follows the taunt of a swordsman instead of its weakest back-row target', () => {
  const TAUNT: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'taunt' };
  const run = createBattle({
    enemies: [{ kind: 'sniper', row: 'back' }],
    seed: 1,
    level: 1,
    partyGambits: [[HOLD], [TAUNT], [HOLD], [HOLD]],
  });
  for (const ally of run.allies) ally.gauge = 0;
  run.allies[1].gauge = run.tune.gaugeMax;
  run.enemies[0].gauge = 0;
  stepBattle(run);
  expect(run.allies[1].tauntTargetId).toBe('sniper-0');

  for (const ally of run.allies) ally.gauge = 0;
  run.enemies[0].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const attack = run.events.find(event => event.action === 'enemyAttack' && event.actorId === 'sniper-0');
  expect(attack?.targets[0]?.id).toBe('swordsman-1');
});

test('a sniper targets the front row by the same HP share when the back row is empty', () => {
  const run = createBattle({
    enemies: [{ kind: 'sniper', row: 'back' }],
    seed: 1,
    level: 1,
    partyGambits: [[HOLD], [HOLD], [HOLD], [HOLD]],
  });
  const byId = (id: string) => run.allies.find(ally => ally.id === id)!;
  for (const id of ['archer-2', 'mage-3']) {
    const ally = byId(id);
    ally.hp = 0;
    ally.alive = false;
  }
  byId('swordsman-0').hp = 80;
  byId('swordsman-1').hp = 20;
  for (const ally of run.allies) ally.gauge = 0;
  run.enemies[0].gauge = run.tune.gaugeMax;
  stepBattle(run);
  const attack = run.events.find(event => event.action === 'enemyAttack' && event.actorId === 'sniper-0');
  expect(attack?.targets[0]?.id).toBe('swordsman-1');
});

test('a gambit that targets the back row first wins more battles against the snipers', () => {
  const SNIPER_FIRST: GambitSet = {
    swordsman: [NEAREST],
    archer: [{ when: { kind: 'backRowEnemy' }, then: 'attack' }, NEAREST],
    mage: [{ when: { kind: 'backRowEnemy' }, then: 'attack' }, NEAREST],
    cleric: [{ when: { kind: 'backRowEnemy' }, then: 'attack' }, NEAREST],
  };
  const wins = (gambits: GambitSet): number => {
    let count = 0;
    for (let seed = 0; seed < 50; seed++) {
      const result = runBattle({ encounter: 'ambush', seed, level: 10, enemyLevel: 10, gambits });
      if (result.outcome === 'win') count++;
    }
    return count;
  };
  expect(wins(GAMBITS.naive)).toBe(36);
  expect(wins(SNIPER_FIRST)).toBe(45);
});
