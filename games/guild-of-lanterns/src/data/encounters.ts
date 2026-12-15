// The encounters: a fixed set of enemies in two rows. The combinations are chosen so that the order of the
// targets and the row matter (a flying enemy behind a tough one, a healer behind a horde, and so on).
import type { EncounterDef, EncounterId } from './types.ts';

export const ENCOUNTERS: Record<EncounterId, EncounterDef> = {
  // Plain soldiers and a small horde: the gambit matters least here.
  field: {
    name: 'field',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
  },
  // A tough front and two flying enemies behind it: swordsmen cannot reach either kind well.
  sky: {
    name: 'sky',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
  },
  // A healer behind a horde: leaving it alive makes the horde last.
  pack: {
    name: 'pack',
    enemies: [
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
  },
  // A healer and a tough front with plain soldiers: the order to take them matters.
  guard: {
    name: 'guard',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
  },
  // Every trait at once: the encounter where a full gambit should show the most.
  mixed: {
    name: 'mixed',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
  },
  // A large tough body with flying enemies and a horde around it.
  brute: {
    name: 'brute',
    enemies: [
      { kind: 'brute', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
  },
  // A gale of wind: fire cuts the large body, and the archer's aim brings it down.
  gale: {
    name: 'gale',
    enemies: [
      { kind: 'storm', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
  },
  // The dark of the forest: light cuts the undead, and water answers the fire of the shaman.
  crypt: {
    name: 'crypt',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'undead', row: 'front' },
      { kind: 'undead', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
  },
  // A sniper behind plain soldiers: it shoots the weakest ally in the back row while the front holds the line.
  ambush: {
    name: 'ambush',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'sniper', row: 'back' },
      { kind: 'sniper', row: 'back' },
    ],
  },
  // The forest lord's hall: the lord waits in front with a harpy behind it, and the open front seats are where its
  // wolves appear when its HP falls below half.
  lord: {
    name: 'lord',
    enemies: [
      { kind: 'forestLord', row: 'front' },
      { kind: 'harpy', row: 'back' },
    ],
  },
};

export const ENCOUNTER_IDS: readonly EncounterId[] = [
  'field',
  'sky',
  'pack',
  'guard',
  'mixed',
  'brute',
  'gale',
  'crypt',
  'ambush',
  'lord',
];
