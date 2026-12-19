// The dive's values. Everything here is provisional (仮). HP and MP carry from floor to floor; the party rests a
// little between floors, and a dive that returns or clears carries home a reward for the floors it cleared.

export const DIVE_TUNE = {
  restHp: 0.15, // share of max HP a living ally recovers between floors
  restMp: 0.2, // share of max MP a living ally recovers between floors
  restSpirit: 0.2, // share of max spirit a living ally recovers between floors
  expPerFloor: 10, // experience carried home for each cleared floor
  moneyPerFloor: 10, // money carried home for each cleared floor
  materialsPerFloor: 2, // materials carried home for each cleared floor
  defaultRetreatFloor: 5, // cleared floor the retreat builder starts on; the builder stops before the last floor
  defaultRetreatHpPct: 50, // %; the retreat builder starts the party HP rule at this share
  defaultRetreatAnyHpPct: 50, // %; the retreat builder starts the one-ally HP rule at this share
  defaultRetreatMpPct: 30, // %; the retreat builder starts the mage MP rule at this share
  defaultRetreatOmen: 'flying', // the omen the next-floor retreat builder starts on
  retreatAnyHpPctSteps: [30, 50, 70], // %; the shares the one-ally HP retreat offers
  carryCapacity: 60, // money + materials × carryMaterialWeight a dive may carry home
  carryMaterialWeight: 3, // capacity units one material takes
  defaultRetreatCarryPct: 100, // %; the retreat builder starts the carry rule at this share
  retreatCarryPctSteps: [50, 80, 100], // %; the shares the carry retreat offers
  omenFloorsAhead: 2, // how many floors past the entrance the departure shows before only the omen
  omenArcherBonus: 1, // extra floor the departure shows when the party has an archer
} as const;

export type DiveTune = typeof DIVE_TUNE;

// The guild dive's experience: every member who comes home carries the same amount, not a share of the party's.
// A cleared floor pays `floorExp` by its depth (the first value for the first floor, the last one for any floor past
// the table) times the dungeon's level. A member `lowLevelGap` levels above the dungeon carries `lowLevelMul` of it.
// Everything here is provisional (仮).
export const DIVE_EXP_TUNE = {
  floorExp: [10, 12, 14, 16, 18, 22, 26, 30, 35, 40] as const,
  lowLevelGap: 5,
  lowLevelMul: 0.5,
} as const;

// What a wipe leaves behind and what a rescue brings home. Everything here is provisional (仮).
export const WIPE_TUNE = {
  lostAfter: 5, // other dives or matches that may end while a member is stranded before it is lost
  reviveMaterials: 10, // materials a rescued member costs to revive
  safeAtOnce: 0.8, // share of members who come home safe right after they are stranded
  safeDropPerWait: 0.175, // share the safe chance loses for each other dive or match that ended while stranded
  restAfter: 3, // other dives or matches a downed member rests through before it comes back
  rescueSeed: 1, // seed the rescue outcomes come from; the guild keeps it in its save
} as const;

export type WipeTune = typeof WIPE_TUNE;

// The charge of the rescue the league sends when the guild has nobody left to send: each stranded member at the level
// of the dungeon it waits in. Everything here is provisional (仮).
export const LEAGUE_RESCUE_TUNE = {
  moneyPerMemberLevel: 2, // money for each stranded member and each level of its dungeon
} as const;

export type LeagueRescueTune = typeof LEAGUE_RESCUE_TUNE;

// The dungeon's wear: a dungeon trodden again and again gets picked over, and what it pays out shrinks until other
// dives or matches give it time to settle. Everything here is provisional (仮).
export const DUNGEON_WEAR_TUNE = {
  max: 20, // highest wear a dungeon reaches
  risePerFloor: 1, // wear a dive in the dungeon adds for each floor it cleared
  fallPerOther: 1, // wear a dungeon loses for each dive in another dungeon that ends
  fallPerMatch: 2, // wear a dungeon loses for each arena match that ends
  minRewardPct: 50, // %; the share of its money and materials a dungeon at the highest wear still pays
  quietBelow: 5, // below this wear the dungeon reads as quiet
  roughBelow: 13, // below this wear (and at or above quietBelow) it reads as getting rough; at or above it, worn
} as const;

export type DungeonWearTune = typeof DUNGEON_WEAR_TUNE;
