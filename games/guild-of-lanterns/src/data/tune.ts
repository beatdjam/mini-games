// The battle's values. Everything here is provisional (仮). The battle advances in fixed steps, so the same seed
// and the same values give the same run.

export const BATTLE_TUNE = {
  dt: 0.1, // s; one step of the fixed clock
  maxSec: 90, // s; past this the battle is a draw
  gaugeMax: 30, // the action gauge; a character acts when it fills and then starts again from 0
  gaugePerSpeed: 1, // gauge a second for one point of speed
  physicalAtkMul: 1, // the attack's share in a physical hit
  physicalDefMul: 1, // the defence's share in a physical hit
  magicAtkMul: 1.2, // the attack's share in a magic hit
  magicDefMul: 0.5, // the defence's share in a magic hit
  toughPhysicalMul: 0.25, // a tough enemy takes this much of a physical hit
  toughMagicMul: 1, // a tough enemy takes this much of a magic hit
  archerFlyingMul: 1.8, // an archer's physical hit on a flying enemy is this much
  aoeMul: 0.65, // one enemy's share of the mage's area hit
  aoeMpCost: 10, // MP the mage spends on the area hit
  guardTakenMul: 0.4, // a guarding character takes this much damage until its next action
  healerHpRatio: 0.7, // the healer mends an ally enemy below this share of its max HP
  healRatio: 0.5, // the healer gives this share of the target's max HP
  hordeCount: 3, // this many living enemies make the horde condition true
  levelHp: 3, // HP gained for each level past the first
  levelAtk: 0.25, // attack gained for each level past the first
  levelDef: 0.1, // defence gained for each level past the first
  levelSpeed: 0.05, // speed gained for each level past the first
  levelMp: 2, // MP gained for each level past the first
  damageVarianceMin: 0.75, // a hit's attack is multiplied by a value in this range
  damageVarianceMax: 1.25,
};

export type BattleTune = typeof BATTLE_TUNE;

// The gambit conditions that compare HP use these shares. The condition itself only carries the name of the
// threshold, so a rule does not carry a number.
export const GAMBIT_TUNE = {
  lowSelfHpPct: 30, // a rule looks at the character's own HP below this share (%)
  lowAllyHpPct: 30, // a rule looks at any living ally's HP below this share (%)
};
