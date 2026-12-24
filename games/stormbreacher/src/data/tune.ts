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
// The shield turns fire into pressure (0..100). The charge spends it; what one stand took sets the squad's next volley.
export const PRESSURE = {
  minCharge: 20,
  critSec: 2.4, // at 100 the plates hold this long, then burst
  brokenSec: 4.5,
  burstDamage: 24,
  hound: 11, // a walking bomb caught on the shield
  nest: 22, // a machine-gun nest's ammunition going up
  blast: 60, // the squad's own charges, taken for them
};
export const CHARGE = { reach: 9, reachPerPressure: 0.2, damage: 160, damagePerPressure: 4.2, critHeal: 15 };
export const SQUAD = {
  start: 12,
  max: 12,
  reinforce: 4, // men who come up through the sea wall's hole
  afterRetry: 8, // at least this many when a line is tried again
  hp: 46,
  mend: 5, // hp a second when nothing is hitting them
  range: 40,
  shutRange: 11, // with the shield up they only look after themselves
  lockRange: 52,
  damage: 8,
  lockDamage: 11,
  lockNestDamage: 26,
};
// The squad's volley when the shield opens: k = what the shield took / fullAt (0..1).
export const VOLLEY = { fullAt: 20, sec: 0.9, secPerK: 1.5, power: 1.2, powerPerK: 1.3, idlePower: 0.6 };
// The enemy line keeps time: reload, level the rifles, fire together.
export const SALVO = { rest: 2.3, aim: 0.95, fire: 1.35, range: 32, shots: 5 };
export const SAPPERS = { men: 4, sec: 10, thickSec: 15, near: 27, fuseSec: 3 };
export const MORTAR = { r: 4.2, sec: 2.2 };
export type EnemyKind = 'grunt' | 'hound' | 'nest' | 'tank' | 'ram';
export const ENEMIES: Record<EnemyKind, { hp: number; r: number; h: number }> = {
  grunt: { hp: 19, r: 0.8, h: 2.5 },
  hound: { hp: 18, r: 0.8, h: 1.5 },
  nest: { hp: 190, r: 3.4, h: 5.6 },
  tank: { hp: 520, r: 2.6, h: 2.8 },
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
export const GATE_GUN = { aimSec: 5.6, holdSec: 7 };
