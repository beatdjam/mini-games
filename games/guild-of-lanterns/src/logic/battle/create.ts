// Building one battle: the party from its class tables and the carried HP, the enemies from an encounter or a list of
// spawns, and the seeded stream the battle draws from.
import { createStreams } from '@engine/core/index.ts';
import { PARTY } from '../../data/classes.ts';
import { ENEMY_GROWTH, type GrowthKind } from '../../data/growth.ts';
import { BATTLE_RULES, type BattleRules } from '../../data/rules.ts';
import { GAMBIT_TUNE } from '../../data/tune.ts';
import type { EnemySpawn, PartySlot, Seat } from '../../data/types.ts';
import type { ActionKind, GambitRule, GambitSet } from '../../data/gambits.ts';
import { enemyStats } from '../growth.ts';
import { memberStats } from '../memberStats.ts';
import type { AllyStart, BattleOptions, BattleRun, Combatant, PartyBase } from './types.ts';

// The battle's own stream: the same seed and values give the same draws, whatever else the game runs.
const STREAM_SALT = { battle: 0x9e3779b9 };

export function createBattle(options: BattleOptions): BattleRun {
  const rules = options.rules ?? BATTLE_RULES;
  const party = options.party ?? PARTY;
  const allies = makeAllies(
    options.level ?? 1,
    options.levels,
    options.growth,
    rules,
    options.gambits,
    options.partyGambits,
    options.fallbacks,
    options.start,
    party,
    options.masteryRanks,
  );
  const spawns = options.enemies ?? rules.encounters[options.encounter!].enemies;
  const enemies = makeEnemies(spawns, rules, options.enemyLevel ?? ENEMY_GROWTH.tableLevel);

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

// The party's values at a level, before any battle. The dive starts its members from these so the HP and MP it
// carries match the battle's own numbers.
export function partyBase(
  level: number,
  rules: BattleRules = BATTLE_RULES,
  party: readonly PartySlot[] = PARTY,
): PartyBase[] {
  const base: PartyBase[] = [];
  for (const slot of party) {
    base.push({
      classKind: slot.classKind,
      row: slot.row,
      attack: rules.classes[slot.classKind].attack,
      ...memberStats(slot.classKind, level, 1, rules),
    });
  }
  return base;
}

function makeAllies(
  level: number,
  levels: readonly number[] | undefined,
  growth: readonly GrowthKind[] | undefined,
  rules: BattleRules,
  classGambits: GambitSet | undefined,
  partyGambits: readonly (readonly GambitRule[])[] | undefined,
  fallbacks: readonly ActionKind[] | undefined,
  starts: readonly AllyStart[] | undefined,
  party: readonly PartySlot[],
  masteryRanks: readonly number[] | undefined,
): Combatant[] {
  const allies: Combatant[] = [];
  for (let i = 0; i < party.length; i++) {
    const slot = party[i];
    const tune = rules.classTune[slot.classKind];
    const rank = masteryRanks?.[i] ?? 1;
    const stats = memberStats(slot.classKind, levels?.[i] ?? level, rank, rules, growth?.[i] ?? 'normal');
    const start = starts?.[i];
    const hp = start ? clamp(start.hp, stats.maxHp) : stats.maxHp;
    const mp = start ? clamp(start.mp, stats.maxMp) : stats.maxMp;
    const spirit = start ? clamp(start.spirit, stats.maxSpirit) : stats.maxSpirit;
    const alive = start ? start.alive && hp > 0 : true;
    allies.push({
      id: `${slot.classKind}-${i}`,
      side: 'ally',
      seat: allySeat(slot, allies),
      classKind: slot.classKind,
      enemyKind: null,
      attack: rules.classes[slot.classKind].attack,
      traits: [],
      element: null,
      row: slot.row,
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
      fallbackAction: fallbacks?.[i] ?? 'attack',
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

function makeEnemies(spawns: readonly EnemySpawn[], rules: BattleRules, level: number): Combatant[] {
  const enemies: Combatant[] = [];
  for (let i = 0; i < spawns.length; i++) {
    const spawn = spawns[i];
    const def = rules.enemies[spawn.kind];
    const stats = enemyStats(def, level);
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
      hp: stats.hp,
      maxHp: stats.hp,
      atk: stats.atk,
      def: stats.def,
      speed: stats.speed,
      mp: 0,
      maxMp: 0,
      spirit: 0,
      maxSpirit: 0,
      reach: def.reach,
      frontPenalty: 1,
      gambitRules: [],
      fallbackAction: 'attack',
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
