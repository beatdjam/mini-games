// One battle, run with a fixed step and a seeded stream, without a page. The loop allocates at the start (the
// characters) and when a character acts (the view a gambit reads); the step itself allocates nothing.
import { createStreams, type Rng } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { chooseRule, type GambitActor, type GambitView } from './gambit.ts';
import { actionAllowed, type ActionKind, type GambitRule, type GambitSet } from '../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { SEAT_TUNE } from '../data/roster.ts';
import {
  AOE_TUNE,
  ASSAULT_TUNE,
  CLERIC_TUNE,
  ELEMENT_TUNE,
  GAMBIT_TUNE,
  INTERRUPT_TUNE,
  SLOW_TUNE,
  TAUNT_TUNE,
  TRIP_TUNE,
  type BattleTune,
  type CritTune,
} from '../data/tune.ts';
import type {
  AttackKind,
  ClassKind,
  Element,
  EncounterId,
  EnemyKind,
  EnemySpawn,
  EnemyTrait,
  PartySlot,
  Row,
  Seat,
  Side,
} from '../data/types.ts';
import { elementMultiplier, elementOfAction } from './elements.ts';
import { masteryStatMul } from './mastery.ts';
import { reachHolds } from './reach.ts';

// The battle's own stream: the same seed and values give the same draws, whatever else the game runs.
const STREAM_SALT = { battle: 0x9e3779b9 };

export type BattleOutcome = 'win' | 'lose' | 'draw';

export interface Combatant extends GambitActor {
  id: string;
  side: Side;
  seat: Seat | null; // an ally's seat in the line; enemies have none
  enemyKind: EnemyKind | null; // enemies only
  attack: AttackKind;
  traits: readonly EnemyTrait[];
  atk: number;
  def: number;
  speed: number;
  reach: number; // how far its normal attack reaches, counted by ROW_REACH
  frontPenalty: number; // share of a physical hit it keeps while it stands in the front row
  gambitRules: readonly GambitRule[]; // the rules this character reads, in order
  gauge: number;
  guarding: boolean;
  covering: boolean; // takes hits aimed at the ally its cover names until its next action
  coverTargetId: string | null; // the ally a cover protects
  taunting: boolean; // draws the chosen enemy's aim to itself while its taunt lasts
  tauntTimer: number; // s left on a taunt
  tauntTargetId: string | null; // the enemy whose aim the taunt pulls
  airborne: boolean; // a flying enemy is out of a melee's reach while it is up
  airTimer: number; // s left until it changes between airborne and landed
  casting: boolean; // an enemy is casting or charging
  aimTarget: GambitActor | null; // the character this enemy is aiming at now
  castKind: 'cast' | 'charge' | null;
  castAction: 'heal' | 'heavyAttack' | 'area' | null;
  castRemain: number; // s left before the cast or charge lands
  castTotal: number; // s the cast or charge takes in all
  castTargetId: string | null; // the ally a heal or a charge is aimed at
  slowTimer: number; // s left before the character's gauge fills at its usual rate
  wardTimer: number; // s left before the cleric's ward stops keeping the damage down
  interrupts: number; // how many casts an archer has interrupted
}

// One source of gambit rules. The comparison and the tests pass the class sets; the page passes one list per party
// slot, so the two swordsmen can carry different rules.
export type BattleGambits =
  { gambits: GambitSet; partyGambits?: never } | { partyGambits: readonly (readonly GambitRule[])[]; gambits?: never };

// The enemies come either from an encounter in the game's table or from a list of spawns (the arena writes its own
// line-ups).
export type BattleEnemies =
  { encounter: EncounterId; enemies?: never } | { enemies: readonly EnemySpawn[]; encounter?: never };

export type BattleOptions = BattleGambits &
  BattleEnemies & {
    seed: number;
    level: number;
    rules?: BattleRules; // left out, the game's own tables are used; the comparison passes the values it is trying
    start?: readonly AllyStart[]; // the party's HP and MP carried in from an earlier battle (the dive)
    party?: readonly PartySlot[]; // left out, the game's own PARTY is used
    slotLimit?: number; // rules a character may read; left out, GAMBIT_TUNE.slots
    masteryRanks?: readonly number[]; // each party slot's mastery rank; left out, every slot is rank 1
  };

// One party slot's state at the start of a battle: the dive passes the HP, MP and life from the last floor.
export interface AllyStart {
  hp: number;
  mp: number;
  spirit: number;
  alive: boolean;
}

// A party member's values before a battle. The dive keeps the HP and MP; makeAllies builds the combatants from these.
export interface PartyBase {
  classKind: ClassKind;
  row: Row;
  attack: AttackKind;
  maxHp: number;
  maxMp: number;
  maxSpirit: number;
  atk: number;
  def: number;
  speed: number;
}

export interface BattleResult {
  outcome: BattleOutcome;
  sec: number;
  steps: number;
  allyHpRatio: number; // the party's remaining HP over its full HP (0-1)
  enemyHpRatio: number;
}

// How well a hit worked, from the multipliers its damage passed through. A blocked hit never reached its target.
export type HitEffect = 'strong' | 'weak' | 'normal' | 'blocked';

export interface BattleEventTarget {
  id: string;
  damage: number;
  heal: number;
  effect: HitEffect;
  crit: boolean; // the hit landed a critical; the view marks it apart from a strong hit
}

// What one character did in a step. A rule index is 0-based and null when no rule held (the fallback) or an enemy
// acted.
export type BattleEventAction =
  ActionKind | 'enemyAttack' | 'enemyArea' | 'heal' | 'casting' | 'pushFront' | 'moveBlocked';

export interface BattleEvent {
  actorId: string;
  action: BattleEventAction;
  rule: number | null;
  targets: readonly BattleEventTarget[];
  noMp?: boolean; // the mage wanted the area hit but its MP was short, so it fell back to the nearest enemy
  interrupted?: boolean; // the archer's shot ended the target's cast or charge
  interruptedCast?: 'heal' | 'heavyAttack' | 'area'; // what the stopped cast would have done
  delayed?: boolean; // a trip pushed the target's next action later
  aimMoved?: boolean; // a taunt turned a charged hit from its first aim
  fromSeat?: Seat; // pushFront only: the ally's seat before it moved; left out on an enemy
  toSeat?: Seat; // pushFront only: the ally's seat after it moved; left out on an enemy
}

// A battle advanced by hand, one fixed step at a time: the page reads the characters and the events of each step.
export interface BattleRun {
  allies: Combatant[];
  enemies: Combatant[];
  steps: number;
  done: boolean;
  events: BattleEvent[]; // the events of the last step, cleared when the next step starts
  tune: BattleTune;
  crit: CritTune;
  slotLimit: number; // rules a character may read
  rng: Rng;
}

export function createBattle(options: BattleOptions): BattleRun {
  const rules = options.rules ?? BATTLE_RULES;
  const party = options.party ?? PARTY;
  const allies = makeAllies(
    options.level,
    rules,
    options.gambits,
    options.partyGambits,
    options.start,
    party,
    options.masteryRanks,
  );
  const spawns = options.enemies ?? rules.encounters[options.encounter!].enemies;
  const enemies = makeEnemies(spawns, rules);

  const streams = createStreams(STREAM_SALT);
  streams.seed(options.seed);
  return {
    allies,
    enemies,
    steps: 0,
    done: false,
    events: [],
    tune: rules.tune,
    crit: rules.crit,
    slotLimit: options.slotLimit ?? GAMBIT_TUNE.slots,
    rng: streams.stream('battle'),
  };
}

// The same order as the loop that runBattle used: flying, the allies' gauges and actions, the enemies' gauges and
// actions, then the end checks.
export function stepBattle(run: BattleRun): void {
  if (run.done) return;
  const tune = run.tune;
  run.events.length = 0;
  run.steps++;
  updateFlying(run.enemies, tune);
  tickTimers(run.allies, tune.dt);
  tickTimers(run.enemies, tune.dt);
  settleRows(run);
  for (const ally of run.allies) {
    if (!ally.alive) continue;
    fillGauge(ally, tune);
    if (ally.gauge >= tune.gaugeMax) {
      ally.gauge = 0;
      ally.guarding = false;
      ally.covering = false;
      ally.coverTargetId = null;
      allyAct(ally, run.allies, run.enemies, tune, run.crit, run.rng, run.events, run.slotLimit);
      // A cover lasts until the character's next action; a taunt runs out on its own timer.
      settleRows(run);
    }
  }
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue;
    // The gauge keeps filling under a cast, so a caster that is left alone keeps its old rhythm.
    fillGauge(enemy, tune);
    if (enemy.casting) {
      enemy.castRemain -= tune.dt;
      if (enemy.castRemain <= 0) {
        resolveCast(enemy, run.enemies, run.allies, tune, run.crit, run.rng, run.events);
        settleRows(run);
      }
      continue;
    }
    if (enemy.gauge >= tune.gaugeMax) {
      enemy.gauge = 0;
      enemy.guarding = false;
      enemy.covering = false;
      enemyAct(enemy, run.enemies, run.allies, tune, run.crit, run.rng, run.events);
      settleRows(run);
    }
  }
  if (!anyAlive(run.allies) || !anyAlive(run.enemies) || run.steps * tune.dt >= tune.maxSec) run.done = true;
}

// The taunt and the slow tick down by hand; a taunt turns off when its time is up.
function tickTimers(actors: Combatant[], dt: number): void {
  for (const actor of actors) {
    if (actor.tauntTimer > 0) {
      actor.tauntTimer -= dt;
      if (actor.tauntTimer <= 0) {
        actor.tauntTimer = 0;
        actor.taunting = false;
        actor.tauntTargetId = null;
      }
    }
    if (actor.slowTimer > 0) {
      actor.slowTimer -= dt;
      if (actor.slowTimer < 0) actor.slowTimer = 0;
    }
    if (actor.wardTimer > 0) {
      actor.wardTimer -= dt;
      if (actor.wardTimer < 0) actor.wardTimer = 0;
    }
  }
}

export function battleResult(run: BattleRun): BattleResult {
  const alliesAlive = anyAlive(run.allies);
  const enemiesAlive = anyAlive(run.enemies);
  let outcome: BattleOutcome = 'draw';
  if (!enemiesAlive && alliesAlive) outcome = 'win';
  else if (!alliesAlive && enemiesAlive) outcome = 'lose';

  return {
    outcome,
    sec: run.steps * run.tune.dt,
    steps: run.steps,
    allyHpRatio: hpRatio(run.allies),
    enemyHpRatio: hpRatio(run.enemies),
  };
}

// One battle to the end, for the comparison and the batch button.
export function runBattle(options: BattleOptions): BattleResult {
  const run = createBattle(options);
  while (!run.done) stepBattle(run);
  return battleResult(run);
}

// The party's values at a level, before any battle. The dive starts its members from these so the HP and MP it
// carries match the battle's own numbers.
export function partyBase(
  level: number,
  rules: BattleRules = BATTLE_RULES,
  party: readonly PartySlot[] = PARTY,
): PartyBase[] {
  const grown = Math.max(0, Math.floor(level) - 1);
  const base: PartyBase[] = [];
  for (const slot of party) {
    const def = rules.classes[slot.classKind];
    const growth = rules.classTune[slot.classKind];
    base.push({
      classKind: slot.classKind,
      row: slot.row,
      attack: def.attack,
      maxHp: Math.round(def.hp + growth.hp * grown),
      maxMp: Math.round(def.mp + growth.mp * grown),
      maxSpirit: Math.round(def.spirit + growth.spirit * grown),
      atk: def.atk + growth.atk * grown,
      def: def.def + growth.def * grown,
      speed: def.speed + growth.speed * grown,
    });
  }
  return base;
}

function makeAllies(
  level: number,
  rules: BattleRules,
  classGambits: GambitSet | undefined,
  partyGambits: readonly (readonly GambitRule[])[] | undefined,
  starts: readonly AllyStart[] | undefined,
  party: readonly PartySlot[],
  masteryRanks: readonly number[] | undefined,
): Combatant[] {
  const base = partyBase(level, rules, party);
  const allies: Combatant[] = [];
  for (let i = 0; i < base.length; i++) {
    const stats = base[i];
    const slot = party[i];
    const tune = rules.classTune[slot.classKind];
    const rank = masteryRanks?.[i] ?? 1;
    const statMul = masteryStatMul(rank);
    const maxHp = Math.round(stats.maxHp * statMul);
    const atk = stats.atk * statMul;
    const start = starts?.[i];
    const hp = start ? clamp(start.hp, maxHp) : maxHp;
    const mp = start ? clamp(start.mp, stats.maxMp) : stats.maxMp;
    const spirit = start ? clamp(start.spirit, stats.maxSpirit) : stats.maxSpirit;
    const alive = start ? start.alive && hp > 0 : true;
    allies.push({
      id: `${slot.classKind}-${i}`,
      side: 'ally',
      seat: allySeat(slot, allies),
      classKind: slot.classKind,
      enemyKind: null,
      attack: stats.attack,
      traits: [],
      element: null,
      row: stats.row,
      hp: alive ? hp : 0,
      maxHp,
      atk,
      def: stats.def,
      speed: stats.speed,
      mp: alive ? mp : 0,
      maxMp: stats.maxMp,
      spirit: alive ? spirit : 0,
      maxSpirit: stats.maxSpirit,
      reach: tune.reach,
      frontPenalty: tune.frontPenalty,
      gambitRules: partyGambits?.[i] ?? classGambits?.[slot.classKind] ?? [],
      gauge: 0,
      alive,
      guarding: false,
      covering: false,
      coverTargetId: null,
      taunting: false,
      tauntTimer: 0,
      tauntTargetId: null,
      airborne: false,
      airTimer: 0,
      casting: false,
      aimTarget: null,
      castKind: null,
      castAction: null,
      castRemain: 0,
      castTotal: 0,
      castTargetId: null,
      slowTimer: 0,
      wardTimer: 0,
      interrupts: 0,
    });
  }
  return allies;
}

// A slot from an older caller may not name a seat; it then fills its row's seats in order.
function allySeat(slot: PartySlot, allies: readonly Combatant[]): Seat {
  if (slot.seat) return slot.seat;
  let taken = 0;
  for (const ally of allies) if (ally.row === slot.row) taken++;
  const first = slot.row === 'front' ? 1 : 4;
  return Math.min(6, first + taken) as Seat;
}

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(max, Math.round(value)));
}

function makeEnemies(spawns: readonly EnemySpawn[], rules: BattleRules): Combatant[] {
  const enemies: Combatant[] = [];
  for (let i = 0; i < spawns.length; i++) {
    const spawn = spawns[i];
    const def = rules.enemies[spawn.kind];
    const flying = def.traits.includes('flying');
    enemies.push({
      id: `${spawn.kind}-${i}`,
      side: 'enemy',
      seat: null,
      classKind: null,
      enemyKind: spawn.kind,
      attack: def.attack,
      traits: def.traits,
      element: def.element,
      row: spawn.row,
      hp: def.hp,
      maxHp: def.hp,
      atk: def.atk,
      def: def.def,
      speed: def.speed,
      mp: 0,
      maxMp: 0,
      spirit: 0,
      maxSpirit: 0,
      reach: def.reach,
      frontPenalty: 1,
      gambitRules: [],
      gauge: 0,
      alive: true,
      guarding: false,
      covering: false,
      coverTargetId: null,
      taunting: false,
      tauntTimer: 0,
      tauntTargetId: null,
      airborne: flying,
      airTimer: flying ? rules.tune.flyingAirSec : 0,
      casting: false,
      aimTarget: null,
      castKind: null,
      castAction: null,
      castRemain: 0,
      castTotal: 0,
      castTargetId: null,
      slowTimer: 0,
      wardTimer: 0,
      interrupts: 0,
    });
  }
  return enemies;
}

function fillGauge(actor: Combatant, tune: BattleTune): void {
  const slow = actor.slowTimer > 0 ? SLOW_TUNE.gaugeMul : 1;
  actor.gauge += actor.speed * tune.gaugePerSpeed * tune.dt * slow;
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
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
  slotLimit: number,
): void {
  if (actor.classKind === null) return;
  const view: GambitView = { self: actor, allies, enemies };
  const chosen = chooseRule(actor.gambitRules, view, slotLimit);
  const target = chosen.target as Combatant | null;
  const attackInstead = (): void => {
    strike(actor, target ?? nearestTarget(enemies), tune, crit, rng, 'attack', chosen.rule, events);
  };
  // A class cannot run another class's skill; the builder never offers it, but a preset or an old save may.
  if (!actionAllowed(actor.classKind, chosen.action)) {
    attackInstead();
    return;
  }
  switch (chosen.action) {
    case 'attack':
      strike(actor, target, tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'aoe': {
      if (actor.classKind === 'mage' && actor.mp >= AOE_TUNE.mpCost) {
        actor.mp -= AOE_TUNE.mpCost;
        const living = countAlive(enemies);
        const share = aoeShare(living);
        const targets: BattleEventTarget[] = [];
        for (const enemy of enemies) {
          if (enemy.alive) {
            const hitResult = hit(actor, enemy, tune, crit, share, rng, true);
            targets.push({
              id: enemy.id,
              damage: hitResult.damage,
              heal: 0,
              effect: hitEffect(actor, enemy, tune, true),
              crit: hitResult.crit,
            });
          }
        }
        actor.gauge -= tune.gaugeMax * (AOE_TUNE.gaugeCost - 1);
        events.push({ actorId: actor.id, action: 'aoe', rule: chosen.rule, targets });
        return;
      }
      // Without the MP the mage falls back to the plain attack, like the last rule, and the event says why.
      const noMp = actor.classKind === 'mage' && actor.mp < AOE_TUNE.mpCost;
      strike(actor, target ?? nearestTarget(enemies), tune, crit, rng, 'attack', chosen.rule, events);
      if (noMp) events[events.length - 1].noMp = true;
      return;
    }
    case 'moveFront':
      actor.row = 'front';
      events.push(selfEvent(actor.id, 'moveFront', chosen.rule));
      return;
    case 'moveBack':
      // The front row never empties: the last living character in it cannot step back.
      if (actor.row === 'front' && !hasOtherLivingFront(actor, allies)) {
        events.push(selfEvent(actor.id, 'moveBlocked', chosen.rule));
        return;
      }
      actor.row = 'back';
      events.push(selfEvent(actor.id, 'moveBack', chosen.rule));
      return;
    case 'guard':
      actor.guarding = true;
      events.push(selfEvent(actor.id, 'guard', chosen.rule));
      return;
    case 'coverFront':
      // Only the swordsman covers; another class falls back to the plain attack.
      if (actor.classKind !== 'swordsman' || !target) {
        attackInstead();
        return;
      }
      actor.covering = true;
      actor.coverTargetId = target.id;
      events.push(selfEvent(actor.id, 'coverFront', chosen.rule));
      return;
    case 'taunt':
      if (actor.classKind !== 'swordsman' || actor.spirit < tune.tauntSpiritCost || !target) {
        attackInstead();
        return;
      }
      actor.spirit -= tune.tauntSpiritCost;
      actor.taunting = true;
      actor.tauntTimer = TAUNT_TUNE.sec;
      actor.tauntTargetId = target.id;
      events.push(selfEvent(actor.id, 'taunt', chosen.rule));
      return;
    case 'heavyBlow':
      if (actor.classKind !== 'swordsman' || actor.spirit < tune.heavyBlowSpiritCost) {
        attackInstead();
        return;
      }
      actor.spirit -= tune.heavyBlowSpiritCost;
      actor.gauge -= tune.heavyBlowGaugePenalty;
      strike(actor, target, tune, crit, rng, 'heavyBlow', chosen.rule, events, tune.heavyBlowMul);
      return;
    case 'trip': {
      if (actor.classKind !== 'swordsman' || actor.spirit < TRIP_TUNE.spiritCost || !target) {
        attackInstead();
        return;
      }
      actor.spirit -= TRIP_TUNE.spiritCost;
      target.gauge -= TRIP_TUNE.gaugeLoss;
      // A tripped caster keeps casting, but its action lands a little later.
      if (target.casting) target.castRemain += TRIP_TUNE.castDelaySec;
      const event = targetEvent(actor.id, target.id, 'trip', chosen.rule);
      event.delayed = true;
      events.push(event);
      return;
    }
    case 'assault': {
      if (actor.classKind !== 'swordsman' || actor.spirit < ASSAULT_TUNE.spiritCost) {
        attackInstead();
        return;
      }
      actor.spirit -= ASSAULT_TUNE.spiritCost;
      actor.gauge -= ASSAULT_TUNE.gaugePenalty;
      // The assault reaches past the front row once, but a flying enemy is still up in the air.
      strike(actor, target, tune, crit, rng, 'assault', chosen.rule, events, 1, null, false, true);
      return;
    }
    case 'aimedShot':
      if (actor.classKind !== 'archer' || actor.spirit < tune.aimedShotSpiritCost) {
        attackInstead();
        return;
      }
      actor.spirit -= tune.aimedShotSpiritCost;
      actor.gauge -= tune.aimedShotGaugePenalty;
      // The shot reaches past the front row; a tough body takes the extra share that offsets its guard.
      strike(
        actor,
        target,
        tune,
        crit,
        rng,
        'aimedShot',
        chosen.rule,
        events,
        tune.aimedShotMul * (target && hasTrait(target, 'tough') ? tune.aimedShotToughMul : 1),
        null,
        true,
        true,
      );
      return;
    case 'doubleShot':
      if (actor.classKind !== 'archer' || actor.spirit < tune.doubleShotSpiritCost) {
        attackInstead();
        return;
      }
      actor.spirit -= tune.doubleShotSpiritCost;
      events.push(doubleShotEvent(actor, target, tune, crit, rng, chosen.rule));
      return;
    case 'interruptShot': {
      if (actor.classKind !== 'archer' || actor.spirit < INTERRUPT_TUNE.spiritCost) {
        attackInstead();
        return;
      }
      if (!target) {
        events.push({ actorId: actor.id, action: 'interruptShot', rule: chosen.rule, targets: [] });
        return;
      }
      actor.spirit -= INTERRUPT_TUNE.spiritCost;
      const stopped = target.casting ? target.castAction : null;
      if (target.casting) {
        actor.interrupts++;
        cancelCast(target);
        target.gauge = 0;
      }
      const hitResult = hit(actor, target, tune, crit, 1, rng);
      events.push({
        actorId: actor.id,
        action: 'interruptShot',
        rule: chosen.rule,
        targets: [
          {
            id: target.id,
            damage: hitResult.damage,
            heal: 0,
            effect: hitEffect(actor, target, tune),
            crit: hitResult.crit,
          },
        ],
        ...(stopped ? { interrupted: true, interruptedCast: stopped } : {}),
      });
      return;
    }
    case 'slowArrow': {
      if (actor.classKind !== 'archer' || actor.spirit < SLOW_TUNE.spiritCost || !target) {
        attackInstead();
        return;
      }
      actor.spirit -= SLOW_TUNE.spiritCost;
      target.slowTimer = SLOW_TUNE.sec;
      strike(actor, target, tune, crit, rng, 'slowArrow', chosen.rule, events, SLOW_TUNE.shotMul);
      return;
    }
    case 'fireAttack':
    case 'waterAttack':
    case 'windAttack':
    case 'earthAttack':
    case 'lightAttack': {
      if (actor.classKind !== 'mage' || actor.mp < tune.elementMpCost) {
        attackInstead();
        return;
      }
      actor.mp -= tune.elementMpCost;
      const element = elementOfAction(chosen.action);
      strike(actor, target, tune, crit, rng, chosen.action, chosen.rule, events, ELEMENT_TUNE.attackMul, element);
      return;
    }
    case 'mend': {
      if (!target) {
        attackInstead();
        return;
      }
      if (actor.classKind !== 'mage' || actor.mp < tune.mendMpCost) {
        strike(actor, nearestTarget(enemies), tune, crit, rng, 'attack', chosen.rule, events);
        return;
      }
      if (target.hp >= target.maxHp) {
        events.push({ actorId: actor.id, action: 'mend', rule: chosen.rule, targets: [] });
        return;
      }
      actor.mp -= tune.mendMpCost;
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + Math.round(target.maxHp * tune.mendHealRatio));
      events.push({
        actorId: actor.id,
        action: 'mend',
        rule: chosen.rule,
        targets: [{ id: target.id, damage: 0, heal: target.hp - before, effect: 'normal', crit: false }],
      });
      return;
    }
    case 'heal': {
      // The cleric's heal is the class's own; another class cannot run it. A short MP falls back to an enemy attack,
      // never to the ally the heal was aimed at.
      if (!target || actor.classKind !== 'cleric' || actor.mp < CLERIC_TUNE.healMpCost) {
        strike(actor, nearestTarget(enemies), tune, crit, rng, 'attack', chosen.rule, events);
        return;
      }
      if (target.hp >= target.maxHp) {
        events.push({ actorId: actor.id, action: 'heal', rule: chosen.rule, targets: [] });
        return;
      }
      actor.mp -= CLERIC_TUNE.healMpCost;
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + Math.round(target.maxHp * CLERIC_TUNE.healRatio));
      events.push({
        actorId: actor.id,
        action: 'heal',
        rule: chosen.rule,
        targets: [{ id: target.id, damage: 0, heal: target.hp - before, effect: 'normal', crit: false }],
      });
      return;
    }
    case 'prayer': {
      if (!target || actor.classKind !== 'cleric' || actor.mp < CLERIC_TUNE.wardMpCost) {
        strike(actor, nearestTarget(enemies), tune, crit, rng, 'attack', chosen.rule, events);
        return;
      }
      actor.mp -= CLERIC_TUNE.wardMpCost;
      target.wardTimer = CLERIC_TUNE.wardSec;
      events.push({
        actorId: actor.id,
        action: 'prayer',
        rule: chosen.rule,
        targets: [{ id: target.id, damage: 0, heal: 0, effect: 'normal', crit: false }],
      });
      return;
    }
    case 'purify': {
      if (actor.classKind !== 'cleric' || actor.mp < CLERIC_TUNE.purifyMpCost) {
        attackInstead();
        return;
      }
      actor.mp -= CLERIC_TUNE.purifyMpCost;
      strike(actor, target, tune, crit, rng, 'purify', chosen.rule, events, CLERIC_TUNE.purifyMul, 'light');
      return;
    }
  }
}

// The archer's two weak hits on the one the condition picked; a kill ends the second hit.
function doubleShotEvent(
  actor: Combatant,
  target: Combatant | null,
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  rule: number | null,
): BattleEvent {
  const targets: BattleEventTarget[] = [];
  for (let i = 0; i < 2; i++) {
    if (!target || !target.alive) break;
    if (!reachHolds(actor, target)) {
      targets.push({ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false });
      break;
    }
    const hitResult = hit(actor, target, tune, crit, tune.doubleShotMul, rng);
    targets.push({
      id: target.id,
      damage: hitResult.damage,
      heal: 0,
      effect: hitEffect(actor, target, tune),
      crit: hitResult.crit,
    });
  }
  return { actorId: actor.id, action: 'doubleShot', rule, targets };
}

// One attack from a rule: the event says whether it landed and on whom.
function strike(
  actor: Combatant,
  target: Combatant | null,
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  action: ActionKind,
  rule: number | null,
  events: BattleEvent[],
  mul = 1,
  element: Element | null = null,
  ignoreFrontPenalty = false,
  forceReach = false,
): void {
  // The cleric's plain attack carries light: it is the class's own attribute, not a chosen skill.
  const attackElement = element ?? (actor.classKind === 'cleric' ? 'light' : null);
  if (target && (forceReach ? !(actor.attack === 'melee' && target.airborne) : reachHolds(actor, target))) {
    const hitResult = hit(actor, target, tune, crit, mul, rng, false, attackElement, ignoreFrontPenalty);
    events.push({
      actorId: actor.id,
      action,
      rule,
      targets: [
        {
          id: target.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, target, tune, false, attackElement, ignoreFrontPenalty),
          crit: hitResult.crit,
        },
      ],
    });
  } else if (target) {
    // The attack was aimed at someone the character cannot reach, such as a melee on a flying enemy.
    events.push({
      actorId: actor.id,
      action,
      rule,
      targets: [{ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false }],
    });
  } else {
    events.push({ actorId: actor.id, action, rule, targets: [] });
  }
}

// The area hit's share for one enemy: the whole hit's total split across the enemies it reaches, with a floor so a
// large group still takes a hit worth the MP and a cap so one enemy takes less than a plain hit.
export function aoeShare(count: number): number {
  if (count <= 0) return AOE_TUNE.maxShare;
  return Math.min(AOE_TUNE.maxShare, Math.max(AOE_TUNE.minShare, AOE_TUNE.total / count));
}

// A guard or a row change: the character itself is the target of the event.
function selfEvent(actorId: string, action: BattleEventAction, rule: number | null): BattleEvent {
  return { actorId, action, rule, targets: [{ id: actorId, damage: 0, heal: 0, effect: 'normal', crit: false }] };
}

// A debuff whose target is someone else: the trip names the enemy it slowed.
function targetEvent(actorId: string, targetId: string, action: BattleEventAction, rule: number | null): BattleEvent {
  return { actorId, action, rule, targets: [{ id: targetId, damage: 0, heal: 0, effect: 'normal', crit: false }] };
}

function enemyAct(
  actor: Combatant,
  enemies: Combatant[],
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
): void {
  actor.aimTarget = null;
  if (hasTrait(actor, 'healer')) {
    const hurt = lowestHpRatioOther(actor, enemies);
    if (hurt && hurt.hp < hurt.maxHp * tune.healerHpRatio) {
      startCast(actor, 'cast', 'heal', hurt.id, tune.castSec, events);
      return;
    }
  }
  if (actor.enemyKind === 'brute') {
    // The charge picks its aim at the start; a taunt can still pull it when the hit lands.
    const target = tauntTarget(actor, allies) ?? coverTarget(actor, nearestTarget(allies), allies);
    if (target) {
      actor.aimTarget = target;
      startCast(actor, 'charge', 'heavyAttack', target.id, tune.chargeSec, events);
    } else {
      events.push({ actorId: actor.id, action: 'enemyAttack', rule: null, targets: [] });
    }
    return;
  }
  if (actor.enemyKind === 'storm') {
    startCast(actor, 'cast', 'area', null, tune.castSec, events);
    return;
  }
  // A taunt pulls the taunted enemy's aim; a covering swordsman can still step in front of the weakest.
  const intended = tauntTarget(actor, allies) ?? nearestTarget(allies);
  enemyStrike(actor, intended, allies, tune, crit, rng, events, 1, 'enemyAttack');
}

// The enemy's hit, with the cover check. The aim stays until the enemy's next action, which is what the
// "aiming at me" and "aiming at an ally" conditions read.
function enemyStrike(
  actor: Combatant,
  intended: Combatant | null,
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
  mul: number,
  action: 'enemyAttack',
  aimMoved = false,
): void {
  const target = coverTarget(actor, intended, allies);
  actor.aimTarget = target;
  let event: BattleEvent;
  if (target && reachHolds(actor, target)) {
    const hitResult = hit(actor, target, tune, crit, mul, rng);
    event = {
      actorId: actor.id,
      action,
      rule: null,
      targets: [
        {
          id: target.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, target, tune),
          crit: hitResult.crit,
        },
      ],
    };
  } else if (target) {
    event = {
      actorId: actor.id,
      action,
      rule: null,
      targets: [{ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false }],
    };
  } else {
    event = { actorId: actor.id, action, rule: null, targets: [] };
  }
  if (aimMoved) event.aimMoved = true;
  events.push(event);
}

// The enemy's time-taking action starts: a heal, the brute's heavy hit, or the storm's area hit.
function startCast(
  actor: Combatant,
  kind: 'cast' | 'charge',
  action: 'heal' | 'heavyAttack' | 'area',
  targetId: string | null,
  sec: number,
  events: BattleEvent[],
): void {
  actor.casting = true;
  actor.castKind = kind;
  actor.castAction = action;
  actor.castRemain = sec;
  actor.castTotal = sec;
  actor.castTargetId = targetId;
  events.push(selfEvent(actor.id, 'casting', null));
}

function cancelCast(actor: Combatant): void {
  actor.casting = false;
  actor.castKind = null;
  actor.castAction = null;
  actor.castRemain = 0;
  actor.castTotal = 0;
  actor.castTargetId = null;
}

// The cast or charge lands. A heal finds its target again if that one fell; a charge re-reads the taunt, so a
// taunter can take the hit even after the charge began.
function resolveCast(
  actor: Combatant,
  enemies: Combatant[],
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
): void {
  const action = actor.castAction;
  const targetId = actor.castTargetId;
  cancelCast(actor);
  if (action === 'heal') {
    let hurt = enemies.find(enemy => enemy.id === targetId && enemy.alive) ?? null;
    if (!hurt) hurt = lowestHpRatioOther(actor, enemies);
    if (!hurt || hurt.hp >= hurt.maxHp) {
      events.push({ actorId: actor.id, action: 'heal', rule: null, targets: [] });
      return;
    }
    const before = hurt.hp;
    hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * tune.healRatio));
    events.push({
      actorId: actor.id,
      action: 'heal',
      rule: null,
      targets: [{ id: hurt.id, damage: 0, heal: hurt.hp - before, effect: 'normal', crit: false }],
    });
    return;
  }
  if (action === 'heavyAttack') {
    const taunter = tauntTarget(actor, allies);
    const stored = allies.find(ally => ally.id === targetId && ally.alive) ?? null;
    const intended = taunter ?? stored ?? nearestTarget(allies);
    const aimMoved = taunter !== null && taunter.id !== targetId;
    enemyStrike(actor, intended, allies, tune, crit, rng, events, tune.bruteHeavyMul, 'enemyAttack', aimMoved);
    return;
  }
  // The storm's area hit reaches every living ally.
  actor.aimTarget = null;
  const targets: BattleEventTarget[] = [];
  for (const ally of allies) {
    if (!ally.alive) continue;
    const hitResult = hit(actor, ally, tune, crit, tune.stormAreaMul, rng);
    targets.push({
      id: ally.id,
      damage: hitResult.damage,
      heal: 0,
      effect: hitEffect(actor, ally, tune),
      crit: hitResult.crit,
    });
  }
  events.push({ actorId: actor.id, action: 'enemyArea', rule: null, targets });
}

// A physical hit is the swordsman's and the archer's; a magic hit is the mage's. The area hit uses the same magic
// with a smaller share for each enemy. A rare critical multiplies the hit. Returns the damage actually taken and
// whether the hit crit.
function hit(
  attacker: Combatant,
  target: Combatant,
  tune: BattleTune,
  crit: CritTune,
  share: number,
  rng: Rng,
  areaHit = false,
  element: Element | null = null,
  ignoreFrontPenalty = false,
): { damage: number; crit: boolean } {
  const magic = areaHit || attacker.attack === 'magic';
  let raw = attacker.atk * rng.rand(tune.damageVarianceMin, tune.damageVarianceMax);
  if (magic) {
    raw = raw * tune.magicAtkMul - target.def * tune.magicDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughMagicMul;
  } else {
    raw = raw * tune.physicalAtkMul - target.def * tune.physicalDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughPhysicalMul;
    if (attacker.classKind === 'archer' && hasTrait(target, 'flying')) raw *= tune.archerFlyingMul;
    // The archer's aim wavers in the front row; an aimed shot does not.
    if (!ignoreFrontPenalty && attacker.row === 'front') raw *= attacker.frontPenalty;
  }
  raw *= share;
  raw *= elementMultiplier(element, target.element);
  if (target.wardTimer > 0) raw *= CLERIC_TUNE.wardTakenMul;
  if (target.guarding) raw *= tune.guardTakenMul;
  const critical = rng.rand(0, 1) < crit.chance;
  if (critical) raw *= crit.mul;
  const damage = Math.max(1, Math.round(raw));
  target.hp -= damage;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
  }
  return { damage, crit: critical };
}

// How well the hit worked, from the multipliers the damage passed through. The random variance is left out: the
// sign of the named multipliers is what the view should show.
function hitEffect(
  attacker: Combatant,
  target: Combatant,
  tune: BattleTune,
  areaHit = false,
  element: Element | null = null,
  ignoreFrontPenalty = false,
): HitEffect {
  const magic = areaHit || attacker.attack === 'magic';
  let mul = 1;
  if (hasTrait(target, 'tough')) mul *= magic ? tune.toughMagicMul : tune.toughPhysicalMul;
  if (!magic && attacker.classKind === 'archer' && hasTrait(target, 'flying')) mul *= tune.archerFlyingMul;
  if (!magic && !ignoreFrontPenalty && attacker.row === 'front') mul *= attacker.frontPenalty;
  mul *= elementMultiplier(element, target.element);
  if (target.wardTimer > 0) mul *= CLERIC_TUNE.wardTakenMul;
  if (target.guarding) mul *= tune.guardTakenMul;
  if (mul > 1) return 'strong';
  if (mul < 1) return 'weak';
  return 'normal';
}

// When a side's front row falls, every living character behind it steps forward. The front row never stays empty.
function settleRows(run: BattleRun): void {
  pushFront(run.allies, run.events);
  pushFront(run.enemies, run.events);
}

function pushFront(actors: Combatant[], events: BattleEvent[]): void {
  if (hasLivingRow(actors, 'front')) return;
  for (const actor of actors) {
    if (!actor.alive || actor.row !== 'back') continue;
    actor.row = 'front';
    // A back seat moves to the front seat in its own column. An enemy has no seat and only changes rows.
    if (actor.seat === null) {
      events.push(selfEvent(actor.id, 'pushFront', null));
      continue;
    }
    const fromSeat = actor.seat;
    actor.seat = (fromSeat - SEAT_TUNE.frontSeats) as Seat;
    events.push({ ...selfEvent(actor.id, 'pushFront', null), fromSeat, toSeat: actor.seat });
  }
}

// The enemy's hit on the ally a swordsman is covering goes to that swordsman, if the enemy can reach it.
function coverTarget(enemy: Combatant, target: Combatant | null, allies: Combatant[]): Combatant | null {
  if (!target || target.row !== 'front') return target;
  for (const ally of allies) {
    if (!ally.alive || !ally.covering || ally === target) continue;
    if (ally.classKind !== 'swordsman' || ally.coverTargetId !== target.id) continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return target;
}

// A taunting swordsman takes the aim of the one enemy it taunted, while that enemy can reach it.
function tauntTarget(enemy: Combatant, allies: Combatant[]): Combatant | null {
  for (const ally of allies) {
    if (!ally.alive || !ally.taunting) continue;
    if (ally.tauntTargetId !== enemy.id) continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return null;
}

function hasOtherLivingFront(actor: Combatant, allies: Combatant[]): boolean {
  for (const ally of allies) {
    if (ally !== actor && ally.alive && ally.row === 'front') return true;
  }
  return false;
}

// The nearest target is in the front row when one lives, else in the back row. An ally's current seat orders the
// targets within that row; an enemy has no seat, so its line keeps the order it was made in.
function nearestTarget(targets: Combatant[]): Combatant | null {
  const row: Row = hasLivingRow(targets, 'front') ? 'front' : 'back';
  let nearest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || target.row !== row) continue;
    if (nearest === null) {
      nearest = target;
      continue;
    }
    if (target.seat !== null && nearest.seat !== null && target.seat < nearest.seat) nearest = target;
  }
  return nearest;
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

function countAlive(actors: Combatant[]): number {
  let count = 0;
  for (const actor of actors) if (actor.alive) count++;
  return count;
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
