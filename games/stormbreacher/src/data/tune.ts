// The numbers that decide how the fight feels. Lengths in metres, times in seconds, angles in radians.
export const MECH = {
  walk: 8,
  guardWalk: 4.7, // with the shield up
  dash: 25,
  dashSec: 0.24,
  dashWait: 0.85,
  hp: 100,
  shieldHalf: 3.15, // the shield covers this to each side
  shieldHeight: 5,
  shieldOut: 1.9, // and stands this far in front
  repair: 11, // hp a second, with the squad around and nothing hitting it
  repairAfter: 2.2, // seconds since the last hit
  softHit: 0.52, // a rifle or machine gun bullet on the body does this share of its damage
  mercy: 0.13, // each time it went down, the next try takes this much less damage...
  mercyMax: 0.4, // ...up to this
};
// The shield turns fire into pressure (0..100). The charge spends it; what one stand took also flies back when it is let go.
export const PRESSURE = {
  minCharge: 20,
  critSec: 2.4, // at 100 the plates hold this long, then burst
  brokenSec: 4.5,
  burstDamage: 24,
  hound: 11, // a walking bomb caught on the shield
  nest: 22, // a machine-gun nest's ammunition going up
  blast: 60, // the squad's own charges, taken for them
};
// A great gun's shell on the shield (logic/shell.ts)
export const SHELL = { pressure: 60, speed: 95, aim: 0.35 }; // aim: rad off the goal it may be thrown
export const CHARGE = { reach: 9, reachPerPressure: 0.2, damage: 160, damagePerPressure: 4.2, critHeal: 15 };
export const SQUAD = {
  start: 12,
  max: 12,
  reinforce: 4, // men who come up through the sea wall's hole
  afterRetry: 8, // at least this many when a line is tried again
  hp: 46,
  mend: 5, // hp a second when nothing is hitting them
  range: 40,
  lockRange: 52,
  damage: 3,
  lockDamage: 4,
  lockNestDamage: 10,
};
// Letting the shield go throws back what it caught: k = what this stand took / fullAt (0..1).
export const RETURN = {
  fullAt: 20,
  least: 2, // took less than this: nothing to throw
  rounds: 4,
  roundsPerK: 14,
  damage: 16,
  damagePerK: 10,
  cone: 0.55, // rad to each side of the way the mech faces
  range: 38,
};
// The enemy line keeps time: reload, level the rifles, fire together.
export const SALVO = { rest: 2.3, aim: 0.95, fire: 1.35, range: 32, shots: 5 };
export const CUT_SEC = 5.2; // the cutscene of the second wave going down
export const SAPPERS = { men: 4, sec: 10, thickSec: 15, near: 27, fuseSec: 3 };
export const MORTAR = { r: 4.2, sec: 2.2 };
export type EnemyKind = 'grunt' | 'hound' | 'nest' | 'tank' | 'ram' | 'target' | 'sniper' | 'barge';
export const ENEMIES: Record<EnemyKind, { hp: number; r: number; h: number }> = {
  grunt: { hp: 19, r: 0.8, h: 2.5 },
  hound: { hp: 18, r: 0.8, h: 1.5 },
  nest: { hp: 190, r: 3.4, h: 5.6 },
  tank: { hp: 520, r: 2.6, h: 2.8 },
  sniper: { hp: 30, r: 0.9, h: 1.9 }, // in a window
  barge: { hp: 95, r: 3.6, h: 3 }, // on the river, a machine gun on its tower
  target: { hp: 14, r: 1, h: 2.6 }, // a board in the drill yard
  ram: { hp: 150, r: 1.9, h: 3.5 }, // their own moving wall: only a charge breaks it
};
export const MAX_ENEMIES = 30;
// The night at the church
export const CHURCH = {
  men: 8, // at least this many hold the sandbags
  vetHp: 78, // those who came through the beach
  recruitHp: 52,
  woundedHp: 60,
  gruntHp: 40,
  minMen: 5, // after a retry
  minWounded: 4,
  darkSight: 9, // how far the men see with no light...
  sightPerPressure: 0.34, // ...and what the glowing shield adds
};
export const WALKER = { hits: 3, start: -62, stop: -21, speed: 0.95, aimSec: 3.6, firstWait: 6, wait: 5.2, line: 2.9 };
// The drill: pressure for the first lesson, and the old gun's seconds
export const DRILL_TUNE = { take: 20, reload: 2.2, aim: 4, hold: 12 };
export const TANK = { range: 62, lockSec: 1.25, reload: 3.4, keep: 27, half: 3 };
export const NEST = { cycle: 4.1, warm: 0.75, fire: 2.35, everySec: 0.105, menShare: 0.62 };
// The marches
export const MARCH = {
  men: 8, // at least this many set out
  minMen: 6, // after a retry
  vetHp: 80,
  recruitHp: 60,
  gruntHp: 24,
  truckHp: 340,
  truckSpeed: 4.4,
  truckGap: 9, // m between the lorries, and behind the mech
  truckShare: 0.4, // of the shots go to the lorries
  quietSec: 3, // so long after a gun falls silent at a barricade another gunner mans it
};
export const CANNON = { firstWait: 4, wait: 4.2, aimSec: 3.4, line: 2.9, blast: 5.2 };
export const SNIPER = { aimSec: 1.9, reload: 2.6, range: 62, damage: 26, pressure: 12 };
export const GATE_GUN = { aimSec: 5.6, holdSec: 7 };
