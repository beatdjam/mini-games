// One battle, run with a fixed step and a seeded stream, without a page. The loop allocates at the start (the
// characters) and when a character acts (the view a gambit reads); the step itself allocates nothing.
import { createStreams, type Rng } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { chooseAction, type GambitActor, type GambitView } from './gambit.ts';
import type { GambitSet } from '../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import type { BattleTune } from '../data/tune.ts';
import type { AttackKind, ClassKind, EncounterId, EnemyKind, EnemyTrait, Row, Side } from '../data/types.ts';

// The battle's own stream: the same seed and values give the same draws, whatever else the game runs.
const STREAM_SALT = { battle: 0x9e3779b9 };

export type BattleOutcome = 'win' | 'lose' | 'draw';

export interface Combatant extends GambitActor {
  id: string;
  side: Side;
  classKind: ClassKind | null; // allies only
  enemyKind: EnemyKind | null; // enemies only
  attack: AttackKind;
  traits: readonly EnemyTrait[];
  atk: number;
  def: number;
  speed: number;
  mp: number;
  maxMp: number;
  gauge: number;
  guarding: boolean;
  airborne: boolean; // a flying enemy is out of a melee's reach while it is up
  airTimer: number; // s left until it changes between airborne and landed
}

export interface BattleOptions {
  encounter: EncounterId;
  seed: number;
  level: number;
  gambits: GambitSet;
  rules?: BattleRules; // left out, the game's own tables are used; the comparison passes the values it is trying
}

export interface BattleResult {
  outcome: BattleOutcome;
  sec: number;
  steps: number;
  allyHpRatio: number; // the party's remaining HP over its full HP (0-1)
  enemyHpRatio: number;
}

export function runBattle(options: BattleOptions): BattleResult {
  const rules = options.rules ?? BATTLE_RULES;
  const tune = rules.tune;
  const allies = makeAllies(options.level, rules);
  const enemies = makeEnemies(options.encounter, rules);

  const streams = createStreams(STREAM_SALT);
  streams.seed(options.seed);
  const rng = streams.stream('battle');

  let steps = 0;
  while (steps * tune.dt < tune.maxSec) {
    steps++;
    updateFlying(enemies, tune);
    for (const ally of allies) {
      if (!ally.alive) continue;
      fillGauge(ally, tune);
      if (ally.gauge >= tune.gaugeMax) {
        ally.gauge = 0;
        ally.guarding = false;
        allyAct(ally, allies, enemies, options.gambits, tune, rng);
      }
    }
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      fillGauge(enemy, tune);
      if (enemy.gauge >= tune.gaugeMax) {
        enemy.gauge = 0;
        enemy.guarding = false;
        enemyAct(enemy, enemies, allies, tune, rng);
      }
    }
    if (!anyAlive(allies) || !anyAlive(enemies)) break;
  }

  const alliesAlive = anyAlive(allies);
  const enemiesAlive = anyAlive(enemies);
  let outcome: BattleOutcome = 'draw';
  if (!enemiesAlive && alliesAlive) outcome = 'win';
  else if (!alliesAlive && enemiesAlive) outcome = 'lose';

  return {
    outcome,
    sec: steps * tune.dt,
    steps,
    allyHpRatio: hpRatio(allies),
    enemyHpRatio: hpRatio(enemies),
  };
}

function makeAllies(level: number, rules: BattleRules): Combatant[] {
  const grown = Math.max(0, Math.floor(level) - 1);
  const allies: Combatant[] = [];
  for (let i = 0; i < PARTY.length; i++) {
    const slot = PARTY[i];
    const def = rules.classes[slot.classKind];
    const growth = rules.classTune[slot.classKind];
    const maxHp = Math.round(def.hp + growth.hp * grown);
    const maxMp = Math.round(def.mp + growth.mp * grown);
    allies.push({
      id: `${slot.classKind}-${i}`,
      side: 'ally',
      classKind: slot.classKind,
      enemyKind: null,
      attack: def.attack,
      traits: [],
      row: slot.row,
      hp: maxHp,
      maxHp,
      atk: def.atk + growth.atk * grown,
      def: def.def + growth.def * grown,
      speed: def.speed + growth.speed * grown,
      mp: maxMp,
      maxMp,
      gauge: 0,
      alive: true,
      guarding: false,
      airborne: false,
      airTimer: 0,
    });
  }
  return allies;
}

function makeEnemies(encounter: EncounterId, rules: BattleRules): Combatant[] {
  const defs = rules.encounters[encounter].enemies;
  const enemies: Combatant[] = [];
  for (let i = 0; i < defs.length; i++) {
    const spawn = defs[i];
    const def = rules.enemies[spawn.kind];
    const flying = def.traits.includes('flying');
    enemies.push({
      id: `${spawn.kind}-${i}`,
      side: 'enemy',
      classKind: null,
      enemyKind: spawn.kind,
      attack: def.attack,
      traits: def.traits,
      row: spawn.row,
      hp: def.hp,
      maxHp: def.hp,
      atk: def.atk,
      def: def.def,
      speed: def.speed,
      mp: 0,
      maxMp: 0,
      gauge: 0,
      alive: true,
      guarding: false,
      airborne: flying,
      airTimer: flying ? rules.tune.flyingAirSec : 0,
    });
  }
  return enemies;
}

function fillGauge(actor: Combatant, tune: BattleTune): void {
  actor.gauge += actor.speed * tune.gaugePerSpeed * tune.dt;
}

// A flying enemy comes down for a while, then rises again. Melee can reach it only while it is down.
function updateFlying(enemies: Combatant[], tune: BattleTune): void {
  for (const enemy of enemies) {
    if (!enemy.alive || !hasTrait(enemy, 'flying')) continue;
    enemy.airTimer -= tune.dt;
    if (enemy.airTimer > 0) continue;
    if (enemy.airborne) {
      enemy.airborne = false;
      enemy.airTimer = tune.flyingLandSec;
    } else {
      enemy.airborne = true;
      enemy.airTimer = tune.flyingAirSec;
    }
  }
}

function allyAct(
  actor: Combatant,
  allies: Combatant[],
  enemies: Combatant[],
  gambits: GambitSet,
  tune: BattleTune,
  rng: Rng,
): void {
  if (actor.classKind === null) return;
  const view: GambitView = { self: actor, allies, enemies };
  const action = chooseAction(gambits[actor.classKind], view, tune.hordeCount);
  switch (action) {
    case 'attackNearest': {
      const target = nearestTarget(actor, enemies);
      if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
      return;
    }
    case 'attackFlying': {
      const target = firstWithTrait(enemies, 'flying');
      if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
      return;
    }
    case 'attackHealer': {
      const target = firstWithTrait(enemies, 'healer');
      if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
      return;
    }
    case 'attackTough': {
      const target = firstWithTrait(enemies, 'tough');
      if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
      return;
    }
    case 'attackLowestHp': {
      const target = lowestHpTarget(actor, enemies, allies);
      if (target) hit(actor, target, tune, 1, rng);
      return;
    }
    case 'aoe':
      if (actor.classKind === 'mage' && actor.mp >= tune.aoeMpCost) {
        actor.mp -= tune.aoeMpCost;
        for (const target of enemies) {
          if (target.alive) hit(actor, target, tune, tune.aoeMul, rng, true);
        }
        return;
      }
      // Without the MP the mage falls back to the nearest enemy, like the last rule.
      nearestAttack(actor, allies, enemies, tune, rng);
      return;
    case 'moveFront':
      actor.row = 'front';
      return;
    case 'moveBack':
      actor.row = 'back';
      return;
    case 'guard':
      actor.guarding = true;
      return;
  }
}

function nearestAttack(actor: Combatant, allies: Combatant[], enemies: Combatant[], tune: BattleTune, rng: Rng): void {
  const target = nearestTarget(actor, enemies);
  if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
}

function enemyAct(actor: Combatant, enemies: Combatant[], allies: Combatant[], tune: BattleTune, rng: Rng): void {
  if (hasTrait(actor, 'healer')) {
    const hurt = lowestHpRatioOther(actor, enemies);
    if (hurt && hurt.hp < hurt.maxHp * tune.healerHpRatio) {
      hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * tune.healRatio));
      return;
    }
  }
  const target = nearestTarget(actor, allies);
  if (target && canReach(actor, target, allies, enemies)) hit(actor, target, tune, 1, rng);
}

// A physical hit is the swordsman's and the archer's; a magic hit is the mage's. The area hit uses the same magic
// with a smaller share for each enemy.
function hit(attacker: Combatant, target: Combatant, tune: BattleTune, share: number, rng: Rng, areaHit = false): void {
  const magic = areaHit || attacker.attack === 'magic';
  let raw = attacker.atk * rng.rand(tune.damageVarianceMin, tune.damageVarianceMax);
  if (magic) {
    raw = raw * tune.magicAtkMul - target.def * tune.magicDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughMagicMul;
  } else {
    raw = raw * tune.physicalAtkMul - target.def * tune.physicalDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughPhysicalMul;
    if (attacker.classKind === 'archer' && hasTrait(target, 'flying')) raw *= tune.archerFlyingMul;
  }
  raw *= share;
  if (target.guarding) raw *= tune.guardTakenMul;
  target.hp -= Math.max(1, Math.round(raw));
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
  }
}

// Melee reaches the back row only while the front row is empty. A swordsman can reach a flying enemy only while
// it has come down.
function canReach(attacker: Combatant, target: Combatant, allies: Combatant[], enemies: Combatant[]): boolean {
  if (attacker.attack !== 'melee') return true;
  if (attacker.side === 'ally') {
    if (hasTrait(target, 'flying')) return !target.airborne;
    if (target.row === 'back' && hasLivingRow(enemies, 'front')) return false;
  } else if (target.row === 'back' && hasLivingRow(allies, 'front')) {
    return false;
  }
  return true;
}

function nearestTarget(_attacker: Combatant, targets: Combatant[]): Combatant | null {
  const row: Row = hasLivingRow(targets, 'front') ? 'front' : 'back';
  for (const target of targets) if (target.alive && target.row === row) return target;
  return null;
}

function firstWithTrait(targets: Combatant[], trait: EnemyTrait): Combatant | null {
  for (const target of targets) if (target.alive && hasTrait(target, trait)) return target;
  return null;
}

// The lowest HP the character can actually reach: a swordsman looks past a flying enemy to the next one.
function lowestHpTarget(attacker: Combatant, targets: Combatant[], allies: Combatant[]): Combatant | null {
  let lowest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || !canReach(attacker, target, allies, targets)) continue;
    if (!lowest || target.hp < lowest.hp) lowest = target;
  }
  return lowest;
}

function lowestHpRatioOther(actor: Combatant, allies: Combatant[]): Combatant | null {
  let lowest: Combatant | null = null;
  for (const ally of allies) {
    if (!ally.alive || ally === actor) continue;
    if (!lowest || ally.hp / ally.maxHp < lowest.hp / lowest.maxHp) lowest = ally;
  }
  return lowest;
}

function hasTrait(actor: Combatant, trait: EnemyTrait): boolean {
  return actor.traits.includes(trait);
}

function hasLivingRow(actors: Combatant[], row: Row): boolean {
  for (const actor of actors) if (actor.alive && actor.row === row) return true;
  return false;
}

function anyAlive(actors: Combatant[]): boolean {
  for (const actor of actors) if (actor.alive) return true;
  return false;
}

function hpRatio(actors: Combatant[]): number {
  let hp = 0;
  let max = 0;
  for (const actor of actors) {
    hp += actor.hp;
    max += actor.maxHp;
  }
  return max === 0 ? 0 : hp / max;
}
