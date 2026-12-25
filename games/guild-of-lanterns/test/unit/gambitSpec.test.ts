// Each condition of spec/06-gambits.md written again as a plain filter and an order, and compared with what the rule
// reader picks on random fields. The oracle shares no code with the reader.
import { expect, test } from 'vitest';
import { ALLY_ELEMENTS, ELEMENTS, ELEMENT_BEATS } from '../../src/data/elements.ts';
import type { ConditionKind, GambitCondition } from '../../src/data/gambits.ts';
import { GAMBIT_TUNE } from '../../src/data/tune.ts';
import type { EnemyTrait } from '../../src/data/types.ts';
import { conditionTarget, type GambitActor, type GambitView } from '../../src/logic/gambit.ts';
import { CONDITION_KINDS } from '../../src/logic/save/page.ts';

const FIELDS = 4000;
const TRAITS: readonly EnemyTrait[] = ['flying', 'healer', 'tough'];

// A plain linear generator is enough to vary the fields; the same start gives the same fields.
let state = 1;
function below(most: number): number {
  state = (Math.imul(state, 1103515245) + 12345) >>> 0;
  return (state >>> 8) % most;
}

function unit(enemy: boolean): GambitActor {
  const maxHp = 5 + below(4) * 5;
  const alive = below(5) > 0;
  const element = enemy ? (ELEMENTS[below(ELEMENTS.length + 1)] ?? null) : null;
  return {
    classKind: enemy ? null : 'archer',
    hp: alive ? 1 + below(maxHp) : 0,
    maxHp,
    mp: 0,
    maxMp: 0,
    spirit: 0,
    maxSpirit: 0,
    alive,
    row: below(2) === 0 ? 'front' : 'back',
    traits: enemy ? TRAITS.filter(() => below(3) === 0) : [],
    element,
    attack: 'ranged',
    reach: 3,
    airborne: false,
    casting: enemy && below(3) === 0,
    aimTarget: null,
    aimStep: 0,
    actedStep: 0,
  };
}

function field(): GambitView {
  const allies = Array.from({ length: 1 + below(4) }, () => unit(false));
  const self = allies[below(allies.length)]!;
  self.alive = true;
  self.hp = Math.max(1, self.hp);
  const enemies = Array.from({ length: 1 + below(6) }, () => unit(true));
  for (const ally of allies) ally.actedStep = below(6);
  for (const enemy of enemies) {
    enemy.aimTarget = allies[below(allies.length + 1)] ?? null;
    enemy.aimStep = below(6);
  }
  return { self, allies, enemies };
}

function condition(kind: ConditionKind): GambitCondition {
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow') return { kind, pct: 10 + below(9) * 10 };
  if (kind === 'enemyWeakTo') return { kind, element: ALLY_ELEMENTS[below(ALLY_ELEMENTS.length)]! };
  if (kind === 'enemyCountAtLeast') return { kind, count: GAMBIT_TUNE.enemyCounts[below(3)]! };
  return { kind } as GambitCondition;
}

// The first of the ones the table's condition allows, in the table's order. The sort keeps the line-up for a tie.
function expected(when: GambitCondition, { self, allies, enemies }: GambitView): GambitActor | null {
  const row = (actor: GambitActor): number => (actor.row === 'front' ? 0 : 1);
  const near = (list: readonly GambitActor[]) => [...list].sort((a, b) => row(a) - row(b))[0] ?? null;
  const weak = (list: readonly GambitActor[]) => [...list].sort((a, b) => a.hp - b.hp || row(a) - row(b))[0] ?? null;
  const foes = enemies.filter(enemy => enemy.alive);
  const friends = allies.filter(ally => ally.alive);
  const share = (actor: GambitActor): number => actor.hp / actor.maxHp;
  switch (when.kind) {
    case 'nearestEnemy':
      return near(foes);
    case 'enemyCountAtLeast':
      return foes.length >= when.count ? near(foes) : null;
    case 'lowestHpEnemy':
      return weak(foes);
    case 'healerEnemy':
      return near(foes.filter(foe => foe.traits.includes('healer')));
    case 'flyingEnemy':
      return near(foes.filter(foe => foe.traits.includes('flying')));
    case 'backRowEnemy':
      return foes.find(foe => foe.row === 'back') ?? null;
    case 'toughEnemy':
      return near(foes.filter(foe => foe.traits.includes('tough')));
    case 'castingEnemy':
      return near(foes.filter(foe => foe.casting));
    case 'enemyWeakTo':
      return weak(foes.filter(foe => foe.element !== null && ELEMENT_BEATS[when.element] === foe.element));
    case 'enemyTargetingSelf':
      return near(foes.filter(foe => foe.aimTarget === self && foe.aimStep >= self.actedStep));
    case 'enemyTargetingAlly':
      return near(foes.filter(foe => foe.aimTarget?.alive && foe.aimTarget !== self && foe.aimStep >= self.actedStep));
    case 'allyHpBelow':
      return (
        friends.filter(ally => ally.hp * 100 <= ally.maxHp * when.pct).sort((a, b) => share(a) - share(b))[0] ?? null
      );
    case 'frontAlly':
      return friends.filter(ally => ally.row === 'front').sort((a, b) => a.hp - b.hp)[0] ?? null;
    case 'selfHpBelow':
      return self.hp * 100 <= self.maxHp * when.pct ? self : null;
    case 'alwaysSelf':
      return self;
  }
}

test.each(CONDITION_KINDS)('%s picks the one the specification names on random fields', kind => {
  let picked = 0;
  for (let at = 0; at < FIELDS; at++) {
    const view = field();
    const when = condition(kind);
    const wanted = expected(when, view);
    if (wanted) picked++;
    if (conditionTarget(when, view) !== wanted) {
      expect.fail(`field ${at}: ${JSON.stringify(when)} on ${JSON.stringify(view.enemies.map(foe => foe.hp))}`);
    }
  }
  expect(picked).toBeGreaterThan(0);
});
