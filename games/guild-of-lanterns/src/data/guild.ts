// The guild's own values: the roster's size, the scouts the desk offers, the rescue requests and the facilities. The
// functions that read them live in src/logic/guild/. Everything here is provisional (仮).
import type { GrowthKind } from './growth.ts';
import type { ClassKind, Row } from './types.ts';
import { ALLY_ELEMENTS } from './elements.ts';

// The members a guild may hold before the barracks opens more (票2569). Everything here is provisional (仮).
export const GUILD_TUNE = {
  rosterCap: 8, // members; a conquest may bring one past the cap
} as const;

// The parties the guild may send to its dungeons at once. The training hall opens one more party at each of its stages.
// Everything here is provisional (仮).
export const PARTY_GROUP_TUNE = {
  base: 2, // parties the guild may keep before the training hall is built
} as const;

// The facilities: the barracks opens places in the roster and the training hall room for teachers. Each stage asks
// money and materials, and the last stage in a table is the most the guild may build. Everything here is provisional
// (仮).
export type FacilityKind = 'barracks' | 'training';

export interface FacilityStageCost {
  money: number;
  materials: number;
}

export interface FacilityTune {
  placesPerStage: number; // roster places or teachers the stage after the first adds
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

// The scouts: how many candidates the desk holds, the window their level comes from, the names and the price. Everything
// here is provisional (仮).
export const SCOUT_TUNE = {
  candidates: 3, // candidates the desk holds at once
  seed: 1, // the first set of candidates
  minLevel: 1, // the lowest level a candidate may have
  levelBelowGuildCap: 1, // a candidate's level stays this far below the guild's cap
  mageElements: 2, // attributes a scouted mage may cast
  price: {
    base: 20, // the price before the level and the growth
    perLevel: 4, // price for each level the candidate has
    perGrowth: 1, // price for each level the candidate may still grow
  },
  names: [
    'scout.name.aoi',
    'scout.name.kai',
    'scout.name.suzu',
    'scout.name.toya',
    'scout.name.nagi',
    'scout.name.hina',
    'scout.name.fuu',
    'scout.name.ren',
    'scout.name.shion',
    'scout.name.tsumugi',
    'scout.name.yuu',
    'scout.name.rin',
  ] as const,
  classes: ['swordsman', 'archer', 'mage', 'cleric'] as readonly ClassKind[],
  growthKinds: ['early', 'normal', 'late'] as readonly GrowthKind[],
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
