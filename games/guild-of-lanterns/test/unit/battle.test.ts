import { expect, test } from 'vitest';
import { GAMBITS, type ActionKind, type GambitRule } from '../../src/data/gambits.ts';
import { BATTLE_RULES } from '../../src/data/rules.ts';
import { AOE_TUNE, CRIT_TUNE, SLOW_TUNE, TRIP_TUNE } from '../../src/data/tune.ts';
import type { EncounterId, Row } from '../../src/data/types.ts';
import {
  aoeShare,
  createBattle,
  runBattle,
  stepBattle,
  type BattleEvent,
  type BattleRun,
  type HitEffect,
} from '../../src/logic/battle.ts';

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
function firstEffect(encounter: EncounterId, action: ActionKind, actorPrefix: string): HitEffect | null {
  const rule: GambitRule = { when: { kind: 'enemyExists' }, then: action };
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
  expect(firstEffect('sky', 'attackFlying', 'archer')).toBe('strong');
});

test('a physical hit on a tough enemy is weak', () => {
  expect(firstEffect('sky', 'attackTough', 'swordsman')).toBe('weak');
});

test('a melee hit on an airborne flying enemy is blocked', () => {
  expect(firstEffect('sky', 'attackFlying', 'swordsman')).toBe('blocked');
});

const NEAREST: GambitRule = { when: { kind: 'enemyExists' }, then: 'attackNearest' };

test('the area hit splits its total across the enemies it reaches', () => {
  expect(aoeShare(2) * 2).toBeCloseTo(AOE_TUNE.total);
  expect(aoeShare(6) * 6).toBeCloseTo(AOE_TUNE.total);
  expect(aoeShare(6)).toBeLessThan(aoeShare(2));
  expect(aoeShare(100)).toBe(AOE_TUNE.minShare);
});

test('an area hit without enough MP falls back and marks the event', () => {
  const AREA: GambitRule = { when: { kind: 'enemyExists' }, then: 'aoe' };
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
  expect(event?.action).toBe('attackNearest');
  expect(event?.noMp).toBe(true);
  expect(run.allies[3].mp).toBe(0);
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
  expect(event?.targets[0]?.effect).toBe('blocked');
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

test('a covering swordsman takes the hit aimed at the weakest front ally', () => {
  const COVER: GambitRule = { when: { kind: 'enemyExists' }, then: 'coverFront' };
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
  expect(firstEffect('gale', 'fireAttack', 'mage')).toBe('strong');
});

test('a heavy blow spends spirit and takes back gauge', () => {
  const rule: GambitRule = { when: { kind: 'enemyExists' }, then: 'heavyBlow' };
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
  const rule: GambitRule = { when: { kind: 'flyingExists' }, then: 'aimedShot' };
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

test('a double shot makes two hits', () => {
  const rule: GambitRule = { when: { kind: 'enemyExists' }, then: 'doubleShot' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [rule], [NEAREST]],
  });
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'archer-2') ?? null;
  }
  expect(event?.action).toBe('doubleShot');
  expect(event?.targets).toHaveLength(2);
});

test('a taunt pulls the enemy aim to the swordsman', () => {
  const TAUNT: GambitRule = { when: { kind: 'enemyExists' }, then: 'taunt' };
  const run = createBattle({
    encounter: 'sky',
    seed: 1,
    level: 1,
    partyGambits: [[TAUNT], [NEAREST], [NEAREST], [NEAREST]],
  });
  // The other swordsman stays in the front; a harpy in the front can reach the taunting swordsman in the back.
  run.allies[0].row = 'back';
  for (const enemy of run.enemies) if (enemy.enemyKind === 'harpy') enemy.row = 'front';
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.action === 'enemyAttack' && item.targets[0]?.id === 'swordsman-0') ?? null;
  }
  expect(event).toBeTruthy();
});

test('the mage heals the lowest ally with the small heal', () => {
  const MEND: GambitRule = { when: { kind: 'enemyExists' }, then: 'mend' };
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 5,
    partyGambits: [[NEAREST], [NEAREST], [NEAREST], [MEND]],
  });
  run.allies[0].hp = 10;
  let event: BattleEvent | null = null;
  while (!run.done && !event) {
    stepBattle(run);
    event = run.events.find(item => item.actorId === 'mage-3' && item.action === 'mend') ?? null;
  }
  expect(event).toBeTruthy();
  expect(event?.targets[0]?.heal).toBeGreaterThan(0);
});

const CASTING_INTERRUPT: GambitRule = { when: { kind: 'castingExists' }, then: 'interruptShot' };

test('an interrupting shot stops a casting enemy and counts the stop', () => {
  const run = createBattle({
    encounter: 'pack',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [CASTING_INTERRUPT, NEAREST], [NEAREST]],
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
  expect(run.allies[2].interrupts).toBe(1);
  expect(caster.casting).toBe(false);
  // The shot empties the gauge; the same step then adds the shaman's small fill for the first time.
  expect(caster.gauge).toBeLessThan(caster.speed * run.tune.dt + 0.001);
});

test('a taunt takes the brute charge from the front swordsman', () => {
  const TAUNT: GambitRule = { when: { kind: 'enemyExists' }, then: 'taunt' };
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
    partyGambits: [[{ when: { kind: 'enemyExists' }, then: 'trip' }], [NEAREST], [NEAREST], [NEAREST]],
  });
  const slow = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [{ when: { kind: 'enemyExists' }, then: 'slowArrow' }], [NEAREST]],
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
  const BACK: GambitRule = { when: { kind: 'enemyExists' }, then: 'moveBack' };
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
