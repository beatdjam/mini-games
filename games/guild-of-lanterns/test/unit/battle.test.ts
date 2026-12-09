import { expect, test } from 'vitest';
import { GAMBITS, type ActionKind, type GambitRule } from '../../src/data/gambits.ts';
import type { EncounterId, Row } from '../../src/data/types.ts';
import {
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
