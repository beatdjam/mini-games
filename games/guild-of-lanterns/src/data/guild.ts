// The guild's own values: the roster's size, the scouts the desk offers, the rescue requests and the facilities. The
// functions that read them live in src/logic/guild/. Everything here is provisional (仮).
import type { ActionKind, ConditionKind } from './gambits.ts';
import type { AptitudeStat, MemberAptitude } from './growth.ts';
import type { ClassKind, Row } from './types.ts';
import { ALLY_ELEMENTS } from './elements.ts';

// The members a guild may hold before the barracks opens more (票2569). Everything here is provisional (仮).
export const GUILD_TUNE = {
  rosterCap: 8, // members; a conquest may bring one past the cap
} as const;

// The parties the guild may send to its dungeons at once. The war room opens one more party at each of its stages.
// Everything here is provisional (仮).
export const PARTY_GROUP_TUNE = {
  base: 2, // parties the guild may keep before the war room is built
} as const;

// The facilities: the barracks opens places in the roster, the war room one more party and the training hall room for
// teachers. Each stage asks money and materials, and the last stage in a table is the most the guild may build.
// Everything here is provisional (仮).
export type FacilityKind = 'barracks' | 'warRoom' | 'training';

export interface FacilityStageCost {
  money: number;
  materials: number;
}

export interface FacilityTune {
  placesPerStage: number; // roster places, parties or teachers the stage after the first adds
  costs: readonly FacilityStageCost[]; // what each stage asks, from the first
}

export const FACILITY_TUNE: Readonly<Record<FacilityKind, FacilityTune>> = {
  barracks: {
    placesPerStage: 2,
    costs: [
      { money: 30, materials: 10 },
      { money: 60, materials: 20 },
      { money: 100, materials: 40 },
    ],
  },
  warRoom: {
    placesPerStage: 1,
    costs: [
      { money: 30, materials: 10 },
      { money: 60, materials: 20 },
      { money: 100, materials: 40 },
    ],
  },
  training: {
    placesPerStage: 1,
    costs: [
      { money: 24, materials: 8 },
      { money: 48, materials: 16 },
      { money: 80, materials: 30 },
    ],
  },
};

// The apprentices: a finished dive or match teaches each apprentice the base experience, and every level its teacher
// has adds this much again. Everything here is provisional (仮).
export const APPRENTICE_TUNE = {
  expBase: 10, // experience a finished dive or match teaches
  expPerTeacherLevel: 1, // experience for each level the teacher has
} as const;

// What a teacher passes to an apprentice: an ability, a skill or a condition, chosen when the apprentice is placed.
// A finished dive or match counts one round; every `roundsPerStage` rounds opens a stage and `stages` stages finish
// the inheritance. One teacher may teach `teacherApprentices` apprentices in all, and one apprentice may receive
// `apprenticeInheritances` inheritances, never the same kind twice. Everything here is provisional (仮).
export type InheritanceKind = 'ability' | 'skill' | 'condition';

export interface MemberInheritance {
  ability?: MemberAptitude; // percentages added to HP, attack, defence and speed, separate from aptitude
  skill?: ActionKind; // a mastery skill learned before its rank
  condition?: ConditionKind; // one more condition the member may use
  from?: Partial<Record<InheritanceKind, string>>; // each kind's teacher name key
}

export const INHERITANCE_TUNE = {
  kinds: ['ability', 'skill', 'condition'] as readonly InheritanceKind[],
  ability: {
    pctOfCap: 10, // % of the teacher's personal cap passed as the percentage on each stat
    generationMul: 0.5, // each generation after the first passes this share of the last
    stats: ['hp', 'atk', 'def', 'speed'] as readonly AptitudeStat[],
  },
  roundsPerStage: 5, // finished dives or matches for one stage
  stages: 3, // stages that finish an inheritance
  teacherApprentices: 2, // apprentices one teacher may teach in all
  apprenticeInheritances: 2, // inheritances one apprentice may receive
  capBoost: {
    from: 1, // lowest levels a generation raises the personal cap by
    to: 3, // highest levels it raises the personal cap by
    max: 33, // highest personal cap inheritance may reach
  },
} as const;

// The scouts: how many candidates the desk holds, the window their level comes from, the classes and the price.
// Everything here is provisional (仮).
export const SCOUT_TUNE = {
  candidates: 3, // candidates the desk holds at once
  seed: 1, // the first set of candidates
  minLevel: 1, // the lowest level a candidate may have
  levelBelowGuildCap: 1, // a candidate's level stays this far below the guild's cap
  mageElements: 2, // attributes a scouted mage may cast
  freeBelow: 3, // members; with fewer than this and no money for anyone, the cheapest candidate comes for free
  price: {
    base: 20, // the price before the level, the growth and the aptitude
    perLevel: 4, // price for each level the candidate has
    perGrowth: 1, // price for each level the candidate may still grow
    perAptitude: 1, // price for each percentage point of the candidate's aptitude sum
  },
  classes: ['swordsman', 'archer', 'mage', 'cleric'] as readonly ClassKind[],
  elements: ALLY_ELEMENTS,
} as const;

// The row each class starts in. Everything here is provisional (仮).
export const SCOUT_ROWS: Readonly<Record<ClassKind, Row>> = {
  swordsman: 'front',
  archer: 'back',
  mage: 'back',
  cleric: 'back',
};

// What a new guild starts with: money for one rescue of a party that fell on the forest's shallow floor, and a little
// more. Everything here is provisional (仮).
export const START_TUNE = {
  money: 30, // money a new guild holds
} as const;

// What a rescue request costs: a base, the dungeon's level, the floor the party reached and each member add to it.
// Going yourself costs a dive instead. Everything here is provisional (仮).
export const RESCUE_TUNE = {
  base: 3, // money before the dungeon's level, the floor and the members
  perDungeonLevel: 2, // money for each level the dungeon has
  perFloor: 1, // money for each floor the stranded party reached
  perMember: 3, // money for each stranded member
} as const;
