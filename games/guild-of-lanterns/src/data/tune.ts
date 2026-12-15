// The battle's values. Everything here is provisional (仮). The battle advances in fixed steps, so the same seed
// and the same values give the same run.
import type { ClassKind } from './types.ts';

// The distance between rows, counted from the attacker's row to the target's. Everything here is provisional (仮).
export const ROW_REACH = {
  frontFront: 1,
  frontBack: 2,
  backFront: 2,
  backBack: 3,
} as const;

export const BATTLE_TUNE = {
  dt: 0.1, // s; one step of the fixed clock
  maxSec: 90, // s; past this the battle is a draw
  gaugeMax: 30, // the action gauge; a character acts when it fills and then starts again from 0
  gaugePerSpeed: 1, // gauge a second for one point of speed
  physicalAtkMul: 1, // the attack's share in a physical hit
  physicalDefMul: 1, // the defence's share in a physical hit
  magicAtkMul: 1.2, // the attack's share in a magic hit
  magicDefMul: 0.5, // the defence's share in a magic hit
  toughPhysicalMul: 0.65, // a tough enemy takes this much of a physical hit
  toughMagicMul: 1.2, // a tough enemy takes this much of a magic hit
  archerFlyingMul: 1.8, // an archer's physical hit on a flying enemy is this much
  guardTakenMul: 0.4, // a guarding character takes this much damage until its next action
  healerHpRatio: 0.5, // the healer mends an ally enemy below this share of its max HP
  healRatio: 0.18, // the healer gives this share of the target's max HP
  flyingAirSec: 3, // s; a flying enemy stays out of a melee's reach this long
  flyingLandSec: 0.8, // s; a flying enemy comes down into a melee's reach this long
  damageVarianceMin: 0.85, // a hit's attack is multiplied by a value in this range; the narrow spread keeps a hit
  damageVarianceMax: 1.15, // from deciding a whole battle, and the roll for a crit carries the rare spike
  tauntSpiritCost: 7, // spirit the swordsman spends on a taunt
  heavyBlowSpiritCost: 7, // spirit the swordsman spends on a heavy blow
  heavyBlowMul: 2.2, // a heavy blow's share of a normal hit
  heavyBlowGaugePenalty: 6, // gauge taken back after a heavy blow, making the next action later
  aimedShotSpiritCost: 6, // spirit the archer spends on an aimed shot
  aimedShotMul: 1.5, // an aimed shot's share of a normal hit; the archer's flying bonus still applies
  aimedShotToughMul: 1.5, // an aimed shot's extra share against a tough enemy, on top of the reduced physical hit
  aimedShotGaugePenalty: 6, // gauge taken back after an aimed shot
  doubleShotSpiritCost: 5, // spirit the archer spends on a double shot
  doubleShotMul: 0.75, // each of the two hits of a double shot
  elementMpCost: 8, // MP the mage spends on one elemental attack
  mendMpCost: 6, // MP the mage spends on the small heal
  mendHealRatio: 0.16, // share of the target's max HP the small heal gives
  castSec: 1.6, // s a casting enemy takes before its action lands
  chargeSec: 1.4, // s a charging enemy takes before its heavy hit lands
  bruteHeavyMul: 1.7, // the brute's charged hit, as a share of its normal hit
  forestLordHeavyMul: 1.9, // the forest lord's charged hit, heavier than a brute's
  forestLordChargeEvery: 3, // the lord charges its heavy hit on every this-many-th action
  forestLordSummonHpRatio: 0.5, // the lord calls its wolves once when its HP falls below this share of its max
  forestLordSummonWolves: 2, // the wolves the lord calls
  stormAreaMul: 0.55, // the storm's area hit on each living ally, as a share of its normal hit
};

// The cleric's skills: the heal, the ward and the cleansing light. The heal gives more than the mage's small heal, so
// the cleric is the one who mends. Everything here is provisional (仮).
export const CLERIC_TUNE = {
  healMpCost: 7, // MP the cleric spends on the heal
  healRatio: 0.28, // share of the target's max HP the heal gives
  wardMpCost: 6, // MP the cleric spends on the ward
  wardSec: 5, // s the ward keeps the target's damage down
  wardTakenMul: 0.6, // a warded character takes this much damage
  purifyMpCost: 8, // MP the cleric spends on the cleansing light
  purifyMul: 1.5, // the cleansing light's share of a normal hit
} as const;

// The area hit: its total damage is a multiple of one normal hit, split across the enemies it reaches, with a cap
// on what one enemy takes. It costs more MP and more of the next action's gauge, so the mage has to choose when to
// spend it. Everything here is provisional (仮).
export const AOE_TUNE = {
  total: 2.1, // the whole area hit, as a multiple of one normal hit
  minShare: 0.3, // one enemy always takes at least this share, so a large group does not shrug the hit off
  maxShare: 0.8, // one enemy takes at most this share, so a small group is weaker than one plain hit
  mpCost: 15, // MP the mage spends on the area hit; the mage's pool covers two casts
  gaugeCost: 1.5, // the gauge the next action needs, as a multiple of the usual one
} as const;

// The swordsman's taunt: how long the enemy aim keeps turning to the taunter. Everything here is provisional (仮).
export const TAUNT_TUNE = {
  sec: 4, // s the taunt draws the enemy's normal attack and charged aim
} as const;

// The swordsman's trip: it takes gauge from one front enemy, or delays a casting one. Everything here is
// provisional (仮).
export const TRIP_TUNE = {
  spiritCost: 6, // spirit the trip spends
  gaugeLoss: 15, // gauge taken from the target, so its next action is later
  castDelaySec: 0.6, // s added to a casting or charging target's timer
} as const;

// The swordsman's assault: a melee hit that reaches the back row once, then costs gauge. Everything here is
// provisional (仮).
export const ASSAULT_TUNE = {
  spiritCost: 6, // spirit the assault spends
  gaugePenalty: 6, // gauge taken back after the assault, making the next action later
} as const;

// The archer's interrupting shot: it ends a casting or charging enemy and puts its gauge back to empty. Everything
// here is provisional (仮).
export const INTERRUPT_TUNE = {
  spiritCost: 5, // spirit the interrupting shot spends
} as const;

// The archer's slow arrow: how long one enemy's gauge fills slowly. Everything here is provisional (仮).
export const SLOW_TUNE = {
  spiritCost: 6, // spirit the slow arrow spends
  shotMul: 0.7, // the arrow's own hit, as a share of a normal hit
  sec: 3, // s the target's gauge fills at the slower rate
  gaugeMul: 0.7, // the target's gauge fill while slowed, as a share of the usual
} as const;

// How an attack's attribute meets a target's. Everything here is provisional (仮).
export const ELEMENT_TUNE = {
  strongMul: 1.6, // a hit whose attribute beats the target's
  weakMul: 0.7, // a hit whose attribute the target's beats
  attackMul: 1, // the mage's elemental attack against a normal attribute
};

// The critical hit: each attack has a small chance to land one, for a rare burst the planner can enjoy but not rely
// on. Everything here is provisional (仮).
export const CRIT_TUNE = {
  chance: 0.1, // share of attacks that crit
  mul: 2, // a crit's share of the same hit without it
};

export type CritTune = typeof CRIT_TUNE;

export type BattleTune = typeof BATTLE_TUNE;

// How much a class gains for each level past the first. The values are provisional (仮) and aim at about a
// ten-percent gain in HP, attack and defence a level.
export interface ClassGrowth {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
}

// The reach of a class's normal attack, and the share of a physical hit it keeps while it stands in the front row.
// Both are provisional (仮). The distance is counted by ROW_REACH.
export interface ClassReach {
  reach: number;
  frontPenalty: number;
}

export type ClassTune = Record<ClassKind, ClassGrowth & ClassReach>;

export const CLASS_TUNE: ClassTune = {
  swordsman: { hp: 11, atk: 2, def: 0.6, speed: 0.05, mp: 0, spirit: 2, reach: 1, frontPenalty: 1 },
  archer: { hp: 8, atk: 1.9, def: 0.4, speed: 0.05, mp: 0, spirit: 1.5, reach: 3, frontPenalty: 0.7 },
  mage: { hp: 7, atk: 2.4, def: 0.3, speed: 0.05, mp: 2, spirit: 0, reach: 3, frontPenalty: 1 },
  cleric: { hp: 7, atk: 1.8, def: 0.3, speed: 0.05, mp: 2, spirit: 0, reach: 3, frontPenalty: 1 },
};

// Each companion's mastery: the ranks the arena opens by conquests and the small stat gain a rank carries. The point
// thresholds and match gains are kept for the dungeon; the arena no longer reads them. Everything here is provisional
// (仮). A member may later replace the thresholds with its own table.
export const MASTERY_TUNE = {
  thresholds: [0, 4, 10, 18, 28] as const, // points each rank starts at; rank 1 is the first
  winGain: 4, // points a member gains for winning an open match
  loseGain: 1, // points a member gains for a loss or a draw
  replayGain: 1, // points a member gains for playing a match already won
  benchShare: 0.5, // a conquest gives this share of winGain to the members who stayed on the bench
  capPerLeague: 1, // the cap is the conquered leagues times this plus one
  slotRanks: [3, 5] as const, // the ranks that add one more rule slot
  statPerRank: 0.03, // share added to HP and attack for each rank past the first
} as const;

// The gambit conditions that compare HP use these shares. The condition itself only carries the name of the
// threshold, so a rule does not carry a number.
export const GAMBIT_TUNE = {
  slots: 3, // rules a character may carry; a longer list is cut here
  lowSelfHpPct: 30, // a rule looks at the character's own HP below this share (%)
  lowAllyHpPct: 30, // a rule looks at any living ally's HP below this share (%)
  enemyCounts: [2, 3, 4] as const, // 仮; the living-enemy thresholds a rule may ask for
  enemyCountDefault: 3, // 仮; the living-enemy threshold a new rule starts at
};
