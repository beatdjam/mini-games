// One battle, run with a fixed step and a seeded stream, without a page. The loop allocates at the start (the
// characters) and when a character acts (the view a gambit reads); the step itself allocates nothing.
import { createStreams, type Rng } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { chooseRule, type GambitActor, type GambitView } from './gambit.ts';
import type { ActionKind, GambitRule, GambitSet } from '../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { AOE_TUNE, ELEMENT_TUNE, GAMBIT_TUNE, type BattleTune, type CritTune } from '../data/tune.ts';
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
  Side,
} from '../data/types.ts';
import { elementBeats, elementMultiplier, elementOfAction } from './elements.ts';
import { reachHolds } from './reach.ts';

// The battle's own stream: the same seed and values give the same draws, whatever else the game runs.
const STREAM_SALT = { battle: 0x9e3779b9 };

export type BattleOutcome = 'win' | 'lose' | 'draw';

export interface Combatant extends GambitActor {
  id: string;
  side: Side;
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
  covering: boolean; // takes hits aimed at the weakest front ally until its next action
  taunting: boolean; // draws enemy attacks to itself until its next action
  airborne: boolean; // a flying enemy is out of a melee's reach while it is up
  airTimer: number; // s left until it changes between airborne and landed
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
export type BattleEventAction = ActionKind | 'enemyAttack' | 'heal' | 'pushFront' | 'moveBlocked';

export interface BattleEvent {
  actorId: string;
  action: BattleEventAction;
  rule: number | null;
  targets: readonly BattleEventTarget[];
  noMp?: boolean; // the mage wanted the area hit but its MP was short, so it fell back to the nearest enemy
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
  const allies = makeAllies(options.level, rules, options.gambits, options.partyGambits, options.start, party);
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
  settleRows(run);
  for (const ally of run.allies) {
    if (!ally.alive) continue;
    fillGauge(ally, tune);
    if (ally.gauge >= tune.gaugeMax) {
      ally.gauge = 0;
      ally.guarding = false;
      ally.covering = false;
      ally.taunting = false;
      allyAct(ally, run.allies, run.enemies, tune, run.crit, run.rng, run.events, run.slotLimit);
      // A taunt or a cover lasts until the character's next action; so do the marks of being aimed at.
      ally.targeted = false;
      settleRows(run);
    }
  }
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue;
    fillGauge(enemy, tune);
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
): Combatant[] {
  const base = partyBase(level, rules, party);
  const allies: Combatant[] = [];
  for (let i = 0; i < base.length; i++) {
    const stats = base[i];
    const slot = party[i];
    const tune = rules.classTune[slot.classKind];
    const start = starts?.[i];
    const hp = start ? clamp(start.hp, stats.maxHp) : stats.maxHp;
    const mp = start ? clamp(start.mp, stats.maxMp) : stats.maxMp;
    const spirit = start ? clamp(start.spirit, stats.maxSpirit) : stats.maxSpirit;
    const alive = start ? start.alive && hp > 0 : true;
    allies.push({
      id: `${slot.classKind}-${i}`,
      side: 'ally',
      classKind: slot.classKind,
      enemyKind: null,
      attack: stats.attack,
      traits: [],
      element: null,
      row: stats.row,
      hp: alive ? hp : 0,
      maxHp: stats.maxHp,
      atk: stats.atk,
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
      taunting: false,
      targeted: false,
      airborne: false,
      airTimer: 0,
    });
  }
  return allies;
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
      taunting: false,
      targeted: false,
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
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
  slotLimit: number,
): void {
  if (actor.classKind === null) return;
  const view: GambitView = { self: actor, allies, enemies };
  const chosen = chooseRule(actor.gambitRules, view, tune.hordeCount, slotLimit);
  switch (chosen.action) {
    case 'attackNearest':
      strike(actor, nearestTarget(enemies), tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'attackFlying':
      strike(actor, firstWithTrait(enemies, 'flying'), tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'attackHealer':
      strike(actor, firstWithTrait(enemies, 'healer'), tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'attackTough':
      strike(actor, firstWithTrait(enemies, 'tough'), tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'attackLowestHp':
      strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, chosen.action, chosen.rule, events);
      return;
    case 'aoe': {
      if (actor.classKind === 'mage' && actor.mp >= AOE_TUNE.mpCost) {
        actor.mp -= AOE_TUNE.mpCost;
        const living = countAlive(enemies);
        const share = aoeShare(living);
        const targets: BattleEventTarget[] = [];
        for (const target of enemies) {
          if (target.alive) {
            const hitResult = hit(actor, target, tune, crit, share, rng, true);
            targets.push({
              id: target.id,
              damage: hitResult.damage,
              heal: 0,
              effect: hitEffect(actor, target, tune, true),
              crit: hitResult.crit,
            });
          }
        }
        actor.gauge -= tune.gaugeMax * (AOE_TUNE.gaugeCost - 1);
        events.push({ actorId: actor.id, action: 'aoe', rule: chosen.rule, targets });
        return;
      }
      // Without the MP the mage falls back to the nearest enemy, like the last rule, and the event says why.
      const noMp = actor.classKind === 'mage' && actor.mp < AOE_TUNE.mpCost;
      strike(actor, nearestTarget(enemies), tune, crit, rng, 'attackNearest', chosen.rule, events);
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
      // Only the swordsman covers; another class falls back to the nearest enemy.
      if (actor.classKind !== 'swordsman') {
        strike(actor, nearestTarget(enemies), tune, crit, rng, 'attackNearest', chosen.rule, events);
        return;
      }
      actor.covering = true;
      events.push(selfEvent(actor.id, 'coverFront', chosen.rule));
      return;
    case 'taunt':
      if (actor.classKind !== 'swordsman' || actor.spirit < tune.tauntSpiritCost) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.spirit -= tune.tauntSpiritCost;
      actor.taunting = true;
      events.push(selfEvent(actor.id, 'taunt', chosen.rule));
      return;
    case 'heavyBlow':
      if (actor.classKind !== 'swordsman' || actor.spirit < tune.heavyBlowSpiritCost) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.spirit -= tune.heavyBlowSpiritCost;
      actor.gauge -= tune.heavyBlowGaugePenalty;
      strike(
        actor,
        lowestHpTarget(actor, enemies),
        tune,
        crit,
        rng,
        'heavyBlow',
        chosen.rule,
        events,
        tune.heavyBlowMul,
      );
      return;
    case 'aimedShot':
      if (actor.classKind !== 'archer' || actor.spirit < tune.aimedShotSpiritCost) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.spirit -= tune.aimedShotSpiritCost;
      actor.gauge -= tune.aimedShotGaugePenalty;
      strike(
        actor,
        lowestHpWithTrait(enemies, 'flying') ?? lowestHpTarget(actor, enemies),
        tune,
        crit,
        rng,
        'aimedShot',
        chosen.rule,
        events,
        tune.aimedShotMul,
        null,
        true,
      );
      return;
    case 'doubleShot':
      if (actor.classKind !== 'archer' || actor.spirit < tune.doubleShotSpiritCost) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.spirit -= tune.doubleShotSpiritCost;
      events.push(doubleShotEvent(actor, enemies, tune, crit, rng, chosen.rule));
      return;
    case 'fireAttack':
    case 'waterAttack':
    case 'windAttack':
    case 'earthAttack':
    case 'lightAttack':
      if (actor.classKind !== 'mage' || actor.mp < tune.elementMpCost) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.mp -= tune.elementMpCost;
      const element = elementOfAction(chosen.action);
      strike(
        actor,
        (element ? lowestHpWeakTo(actor, enemies, element) : null) ?? lowestHpTarget(actor, enemies),
        tune,
        crit,
        rng,
        chosen.action,
        chosen.rule,
        events,
        ELEMENT_TUNE.attackMul,
        element,
      );
      return;
    case 'mend': {
      const hurt = lowestHpRatioAlly(allies);
      if (actor.classKind !== 'mage' || actor.mp < tune.mendMpCost || !hurt || hurt.hp >= hurt.maxHp) {
        strike(actor, lowestHpTarget(actor, enemies), tune, crit, rng, 'attackLowestHp', chosen.rule, events);
        return;
      }
      actor.mp -= tune.mendMpCost;
      const before = hurt.hp;
      hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * tune.mendHealRatio));
      events.push({
        actorId: actor.id,
        action: 'mend',
        rule: chosen.rule,
        targets: [{ id: hurt.id, damage: 0, heal: hurt.hp - before, effect: 'normal', crit: false }],
      });
      return;
    }
  }
}

// The archer's two weak hits: each one looks again at the nearest enemy, so a kill moves the second hit on.
function doubleShotEvent(
  actor: Combatant,
  enemies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  rule: number | null,
): BattleEvent {
  const targets: BattleEventTarget[] = [];
  for (let i = 0; i < 2; i++) {
    const target = lowestHpTarget(actor, enemies);
    if (!target) break;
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
): void {
  if (target && reachHolds(actor, target)) {
    const hitResult = hit(actor, target, tune, crit, mul, rng, false, element, ignoreFrontPenalty);
    events.push({
      actorId: actor.id,
      action,
      rule,
      targets: [
        {
          id: target.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, target, tune, false, element, ignoreFrontPenalty),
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
// large group still takes a hit worth the MP.
export function aoeShare(count: number): number {
  if (count <= 0) return AOE_TUNE.total;
  return Math.max(AOE_TUNE.minShare, AOE_TUNE.total / count);
}

// A guard or a row change: the character itself is the target of the event.
function selfEvent(actorId: string, action: BattleEventAction, rule: number | null): BattleEvent {
  return { actorId, action, rule, targets: [{ id: actorId, damage: 0, heal: 0, effect: 'normal', crit: false }] };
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
  if (hasTrait(actor, 'healer')) {
    const hurt = lowestHpRatioOther(actor, enemies);
    if (hurt && hurt.hp < hurt.maxHp * tune.healerHpRatio) {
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
  }
  // A taunt pulls the enemy's aim; a covering swordsman can still step in front of the weakest.
  const intended = tauntTarget(actor, allies) ?? nearestTarget(allies);
  const target = coverTarget(actor, intended, allies);
  // The ally keeps the mark until its next action, which is what the allyTargeted rule reads.
  if (target) target.targeted = true;
  if (target && reachHolds(actor, target)) {
    const hitResult = hit(actor, target, tune, crit, 1, rng);
    events.push({
      actorId: actor.id,
      action: 'enemyAttack',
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
    });
  } else if (target) {
    events.push({
      actorId: actor.id,
      action: 'enemyAttack',
      rule: null,
      targets: [{ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false }],
    });
  } else {
    events.push({ actorId: actor.id, action: 'enemyAttack', rule: null, targets: [] });
  }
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
// sign of the named multipliers is what the view should show. An area hit also counts as strong on a horde.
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
  if (target.guarding) mul *= tune.guardTakenMul;
  if (areaHit && hasTrait(target, 'horde')) return 'strong';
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
    events.push(selfEvent(actor.id, 'pushFront', null));
  }
}

// The enemy's hit on the weakest front ally goes to a swordsman that is covering, if the enemy can reach it.
function coverTarget(enemy: Combatant, target: Combatant | null, allies: Combatant[]): Combatant | null {
  if (!target || target.row !== 'front') return target;
  if (target !== weakestFrontAlly(allies)) return target;
  for (const ally of allies) {
    if (!ally.alive || !ally.covering || ally === target) continue;
    if (ally.classKind !== 'swordsman') continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return target;
}

// A taunting swordsman takes the enemy's aim while the enemy can reach it.
function tauntTarget(enemy: Combatant, allies: Combatant[]): Combatant | null {
  for (const ally of allies) {
    if (!ally.alive || !ally.taunting) continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return null;
}

function lowestHpRatioAlly(allies: Combatant[]): Combatant | null {
  let lowest: Combatant | null = null;
  for (const ally of allies) {
    if (!ally.alive) continue;
    if (!lowest || ally.hp / ally.maxHp < lowest.hp / lowest.maxHp) lowest = ally;
  }
  return lowest;
}

function weakestFrontAlly(allies: Combatant[]): Combatant | null {
  let weakest: Combatant | null = null;
  for (const ally of allies) {
    if (!ally.alive || ally.row !== 'front') continue;
    if (!weakest || ally.hp < weakest.hp) weakest = ally;
  }
  return weakest;
}

function hasOtherLivingFront(actor: Combatant, allies: Combatant[]): boolean {
  for (const ally of allies) {
    if (ally !== actor && ally.alive && ally.row === 'front') return true;
  }
  return false;
}

function nearestTarget(targets: Combatant[]): Combatant | null {
  const row: Row = hasLivingRow(targets, 'front') ? 'front' : 'back';
  for (const target of targets) if (target.alive && target.row === row) return target;
  return null;
}

function firstWithTrait(targets: Combatant[], trait: EnemyTrait): Combatant | null {
  for (const target of targets) if (target.alive && hasTrait(target, trait)) return target;
  return null;
}

// The weakest enemy the attribute beats: a fire skill finishes a wind enemy rather than an earth one.
function lowestHpWeakTo(attacker: Combatant, targets: Combatant[], element: Element): Combatant | null {
  let lowest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || !reachHolds(attacker, target) || !elementBeats(element, target.element)) continue;
    if (!lowest || target.hp < lowest.hp) lowest = target;
  }
  return lowest;
}

// The weakest enemy with a trait: an aimed shot finishes a wounded flyer rather than opening the largest one.
function lowestHpWithTrait(targets: Combatant[], trait: EnemyTrait): Combatant | null {
  let lowest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || !hasTrait(target, trait)) continue;
    if (!lowest || target.hp < lowest.hp) lowest = target;
  }
  return lowest;
}

// The lowest HP the character can actually reach: a swordsman looks past a flying enemy to the next one.
function lowestHpTarget(attacker: Combatant, targets: Combatant[]): Combatant | null {
  let lowest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || !reachHolds(attacker, target)) continue;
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
