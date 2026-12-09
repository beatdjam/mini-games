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
  aoeMul: 0.55, // one enemy's share of the mage's area hit
  aoeMpCost: 10, // MP the mage spends on the area hit
  guardTakenMul: 0.4, // a guarding character takes this much damage until its next action
  healerHpRatio: 0.5, // the healer mends an ally enemy below this share of its max HP
  healRatio: 0.18, // the healer gives this share of the target's max HP
  flyingAirSec: 3, // s; a flying enemy stays out of a melee's reach this long
  flyingLandSec: 0.8, // s; a flying enemy comes down into a melee's reach this long
  hordeCount: 3, // this many living enemies make the horde condition true
  damageVarianceMin: 0, // a hit's attack is multiplied by a value in this range; the wide spread keeps one level from
  damageVarianceMax: 2.3, // deciding a whole battle
};

export type BattleTune = typeof BATTLE_TUNE;

// How much a class gains for each level past the first. The values are provisional (仮) and aim at about a
// ten-percent gain in HP, attack and defence a level.
export interface ClassGrowth {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
}

// The reach of a class's normal attack, and the share of a physical hit it keeps while it stands in the front row.
// Both are provisional (仮). The distance is counted by ROW_REACH.
export interface ClassReach {
  reach: number;
  frontPenalty: number;
}

export type ClassTune = Record<ClassKind, ClassGrowth & ClassReach>;

export const CLASS_TUNE: ClassTune = {
  swordsman: { hp: 11, atk: 2, def: 0.6, speed: 0.05, mp: 0, reach: 1, frontPenalty: 1 },
  archer: { hp: 8, atk: 1.9, def: 0.4, speed: 0.05, mp: 0, reach: 3, frontPenalty: 0.7 },
  mage: { hp: 7, atk: 2.4, def: 0.3, speed: 0.05, mp: 2, reach: 3, frontPenalty: 1 },
};

// The gambit conditions that compare HP use these shares. The condition itself only carries the name of the
// threshold, so a rule does not carry a number.
export const GAMBIT_TUNE = {
  slots: 3, // rules a character may carry; a longer list is cut here
  lowSelfHpPct: 30, // a rule looks at the character's own HP below this share (%)
  lowAllyHpPct: 30, // a rule looks at any living ally's HP below this share (%)
  frontAlliesDefaultCount: 1, // the "few front allies" condition starts at this many
};
