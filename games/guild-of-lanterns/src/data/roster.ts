// The guild's roster: who can join the party, their class, row, temperament, face, name and growth. The four who start
// and the four a conquest brings fill fixed slots; the person in each slot is drawn from the pool (memberPool.ts).
// Everything here is provisional (仮).
import type { ActionKind, ConditionKind } from './gambits.ts';
import { zeroAptitude, type GrowthKind, type MemberAptitude } from './growth.ts';
import type { MemberInheritance } from './guild.ts';
import type { ClassKind, Element, Row, Seat } from './types.ts';

// A temperament opens some parts and closes others. A cautious member carries one more rule slot.
export type Temperament = 'cautious' | 'brave';

// One step of a member's mastery table: the rank that opens the actions, and what it teaches. Everything here is
// provisional (仮). A later branch can add more steps at the same rank.
export interface MasteryStep {
  rank: number;
  actions: readonly ActionKind[];
}

// The colour a member keeps from its face's original picture. Another colour adds its name after the face id.
export const ORIGINAL_FACE_COLOR = 'original';

export interface GuildMember {
  id: string;
  classKind: ClassKind;
  row: Row;
  temperament: Temperament;
  elements?: readonly Element[]; // the attributes a mage may cast; another class leaves it out
  mastery?: readonly MasteryStep[]; // what the member learns as its mastery rises
  masteryThresholds?: readonly number[]; // kept for the dungeon; the arena's rank comes from conquests alone
  name: string; // the i18n key of the member's name
  face: string; // the face's id: the art files are portrait-<face>[-<color>].png and face-<face>[-<color>].png
  faceColor: string; // the hair colour of the face; ORIGINAL_FACE_COLOR uses the face's own file
  growthKind: GrowthKind;
  growthCap: number;
  aptitude?: MemberAptitude; // percentage lean on HP, attack, defence and speed; missing reads as none
  inheritance?: MemberInheritance; // what an earlier generation passed on; missing reads as none
  condition: ConditionKind; // the one condition the character adds to the class's own
}

// The parts a temperament keeps out: an action in this list cannot be put in that member's rules.
export const TEMPERAMENTS: Record<Temperament, { bonusSlots: number; deniedActions: readonly ActionKind[] }> = {
  // Guarding and reading HP or a cast; the heavy charge and the heavy blow are closed.
  cautious: { bonusSlots: 1, deniedActions: ['assault', 'heavyBlow'] },
  // The attack skills; covering and stepping back are closed.
  brave: { bonusSlots: 0, deniedActions: ['coverFront', 'moveBack'] },
};

// The attributes each mage may cast: the two mages share the five between them. Everything here is provisional (仮).
export const MAGE_ELEMENTS: Readonly<Record<string, readonly Element[]>> = {
  'mage-1': ['fire', 'water'],
  'mage-2': ['wind', 'earth', 'light'],
};

// The conditions a member carries from the start. Everything here is provisional (仮).
export const COMMON_CONDITIONS: readonly ConditionKind[] = [
  'nearestEnemy',
  'selfHpBelow',
  'alwaysSelf',
  'backRowEnemy',
];

// The conditions a class carries from the start. Everything here is provisional (仮).
export const CLASS_CONDITIONS: Readonly<Record<ClassKind, readonly ConditionKind[]>> = {
  swordsman: ['enemyTargetingSelf', 'enemyTargetingAlly'],
  archer: ['flyingEnemy', 'healerEnemy', 'castingEnemy'],
  mage: ['enemyCountAtLeast', 'enemyWeakTo', 'toughEnemy'],
  cleric: ['allyHpBelow', 'frontAlly'],
};

// The conditions a member carries: the common ones, the class's, and the character's own, in that order.
export function memberConditionKinds(member: GuildMember): ConditionKind[] {
  const conditions: ConditionKind[] = [];
  const inherited = member.inheritance?.condition;
  const list = [...COMMON_CONDITIONS, ...CLASS_CONDITIONS[member.classKind], member.condition];
  if (inherited) list.push(inherited);
  for (const condition of list) {
    if (!conditions.includes(condition)) conditions.push(condition);
  }
  return conditions;
}

// How many inheritances a member has received: none, one or two.
export function memberInheritanceCount(inheritance: MemberInheritance | undefined): number {
  if (!inheritance) return 0;
  return (inheritance.ability ? 1 : 0) + (inheritance.skill ? 1 : 0) + (inheritance.condition ? 1 : 0);
}

// The four who are in the guild from the start: two swordsmen, one archer, one mage.
export const INITIAL_MEMBERS: readonly string[] = ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'];

// The three who go out first: one swordsman, one archer and one mage. The fourth member starts on the bench.
export const INITIAL_PARTY: readonly string[] = ['swordsman-1', 'archer-1', 'mage-1'];

// The party's seats. A league conquest can open more. Everything here is provisional (仮).
export const PARTY_TUNE = {
  seats: 3, // the most members who can go out at once before any conquest
} as const;

// How the party lines up before a battle. Everything here is provisional (仮).
export const FORMATION_TUNE = {
  frontMin: 1, // the fewest; the front row never empties
  // The most members who may stand in the front row, by the party's seats.
  frontMaxBySeats: { 3: 2, 4: 3 } as Readonly<Record<number, number>>,
} as const;

// The six seats: 1-3 in the front row and 4-6 in the back row, drawn as three columns. Everything here is provisional (仮).
export const SEAT_TUNE = {
  seats: 6, // the seats a line can use
  frontSeats: 3, // the seats that make up the front row
  columns: 3, // the columns in a row of the seat drawing
} as const;

export const SEATS: readonly Seat[] = [1, 2, 3, 4, 5, 6] as const;
export const FRONT_SEATS: readonly Seat[] = [1, 2, 3] as const;
export const BACK_SEATS: readonly Seat[] = [4, 5, 6] as const;

export function isSeat(value: unknown): value is Seat {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= SEAT_TUNE.seats;
}

// The row a seat belongs to. The column is kept for the skills that may later reach along it.
export function seatRow(seat: number): Row {
  return seat <= SEAT_TUNE.frontSeats ? 'front' : 'back';
}

export function seatColumn(seat: number): number {
  return ((seat - 1) % SEAT_TUNE.columns) + 1;
}

// The front row's most for a party of this many seats.
export function formationFrontMax(seats: number): number {
  return FORMATION_TUNE.frontMaxBySeats[seats] ?? Math.max(FORMATION_TUNE.frontMin, seats - 1);
}

// Every member in the order the guild lists them. A league conquest adds the member its table names.
export const ROSTER_ORDER: readonly string[] = [
  'swordsman-1',
  'swordsman-2',
  'archer-1',
  'mage-1',
  'cleric-1',
  'archer-2',
  'mage-2',
  'swordsman-3',
];

// The skills each member learns as its mastery rises. The class skills are no longer archive rewards: a member learns
// them here, and a table only names what the member's class, temperament and attributes allow. Everything here is
// provisional (仮).
export const MASTERY_STEPS: Readonly<Record<string, readonly MasteryStep[]>> = {
  'swordsman-1': [
    { rank: 1, actions: ['heavyBlow'] },
    { rank: 2, actions: ['trip'] },
    { rank: 3, actions: ['assault'] },
    { rank: 4, actions: ['taunt'] },
  ],
  'swordsman-2': [
    { rank: 1, actions: ['coverFront'] },
    { rank: 2, actions: ['trip'] },
    { rank: 3, actions: ['taunt'] },
  ],
  'swordsman-3': [
    { rank: 1, actions: ['assault'] },
    { rank: 2, actions: ['trip'] },
    { rank: 3, actions: ['heavyBlow'] },
    { rank: 4, actions: ['taunt'] },
  ],
  'archer-1': [
    { rank: 1, actions: ['aimedShot'] },
    { rank: 2, actions: ['doubleShot'] },
    { rank: 3, actions: ['interruptShot'] },
    { rank: 4, actions: ['slowArrow'] },
  ],
  'archer-2': [
    { rank: 1, actions: ['slowArrow'] },
    { rank: 2, actions: ['aimedShot'] },
    { rank: 3, actions: ['interruptShot'] },
    { rank: 4, actions: ['doubleShot'] },
  ],
  'mage-1': [
    { rank: 1, actions: ['fireAttack'] },
    { rank: 2, actions: ['waterAttack'] },
    { rank: 3, actions: ['aoe'] },
    { rank: 4, actions: ['mend'] },
  ],
  'mage-2': [
    { rank: 1, actions: ['windAttack'] },
    { rank: 2, actions: ['earthAttack'] },
    { rank: 3, actions: ['lightAttack'] },
    { rank: 4, actions: ['aoe'] },
  ],
  // The healer's kit is its role, so the first step keeps the heal from the start.
  'cleric-1': [
    { rank: 1, actions: ['heal', 'prayer'] },
    { rank: 2, actions: ['purify'] },
  ],
};

// The table a scout of the class brings: the table of the class's first slot. Everything here is provisional (仮).
export const CLASS_MASTERY_STEPS: Readonly<Record<ClassKind, readonly MasteryStep[]>> = {
  swordsman: MASTERY_STEPS['swordsman-1']!,
  archer: MASTERY_STEPS['archer-1']!,
  mage: MASTERY_STEPS['mage-1']!,
  cleric: MASTERY_STEPS['cleric-1']!,
};

// The eight slots a guild fills: two swordsmen, an archer and a mage at the start, then the four a league brings. A
// guild draws the person in each slot, so these rows keep the class, row, attributes and mastery the slot brings; the
// face, name, temperament, growth and condition here are the fixed guild a test builds. Everything here is provisional
// (仮).
export const ROSTER: Record<string, GuildMember> = {
  'swordsman-1': {
    id: 'swordsman-1',
    classKind: 'swordsman',
    row: 'front',
    temperament: 'brave',
    mastery: MASTERY_STEPS['swordsman-1'],
    name: 'member.name.lisa',
    face: 'swordsman-1',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'early',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'lowestHpEnemy',
  },
  'swordsman-2': {
    id: 'swordsman-2',
    classKind: 'swordsman',
    row: 'front',
    temperament: 'cautious',
    mastery: MASTERY_STEPS['swordsman-2'],
    name: 'member.name.kou',
    face: 'swordsman-2',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'late',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'frontAlly',
  },
  'archer-1': {
    id: 'archer-1',
    classKind: 'archer',
    row: 'back',
    temperament: 'brave',
    mastery: MASTERY_STEPS['archer-1'],
    name: 'member.name.yuna',
    face: 'archer-1',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'normal',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'lowestHpEnemy',
  },
  'mage-1': {
    id: 'mage-1',
    classKind: 'mage',
    row: 'back',
    temperament: 'cautious',
    elements: MAGE_ELEMENTS['mage-1'],
    mastery: MASTERY_STEPS['mage-1'],
    name: 'member.name.mio',
    face: 'mage-1',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'early',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'frontAlly',
  },
  'cleric-1': {
    id: 'cleric-1',
    classKind: 'cleric',
    row: 'back',
    temperament: 'cautious',
    mastery: MASTERY_STEPS['cleric-1'],
    name: 'member.name.noa',
    face: 'cleric-1',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'normal',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'enemyTargetingAlly',
  },
  'archer-2': {
    id: 'archer-2',
    classKind: 'archer',
    row: 'back',
    temperament: 'cautious',
    mastery: MASTERY_STEPS['archer-2'],
    name: 'member.name.yui',
    face: 'archer-2',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'late',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'enemyTargetingAlly',
  },
  'mage-2': {
    id: 'mage-2',
    classKind: 'mage',
    row: 'back',
    temperament: 'brave',
    elements: MAGE_ELEMENTS['mage-2'],
    mastery: MASTERY_STEPS['mage-2'],
    name: 'member.name.sera',
    face: 'mage-2',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'late',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'lowestHpEnemy',
  },
  'swordsman-3': {
    id: 'swordsman-3',
    classKind: 'swordsman',
    row: 'front',
    temperament: 'brave',
    mastery: MASTERY_STEPS['swordsman-3'],
    name: 'member.name.gai',
    face: 'swordsman-3',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'normal',
    growthCap: 30,
    aptitude: zeroAptitude(),
    condition: 'toughEnemy',
  },
};

// The attributes a member's magic may carry. Only a mage names them; another class carries none.
export function memberElements(member: GuildMember): readonly Element[] {
  return member.elements ?? [];
}

// Whether the member may use an attribute. A class other than the mage is not limited by the table.
export function memberElementAllowed(member: GuildMember, element: Element): boolean {
  if (member.classKind !== 'mage' || !member.elements) return true;
  return member.elements.includes(element);
}

// The skills the member has learned by this mastery rank. A step opens at its rank and stays open.
export function memberMasteryActions(member: GuildMember, rank: number): ActionKind[] {
  const actions: ActionKind[] = [];
  for (const step of member.mastery ?? []) {
    if (step.rank > rank) continue;
    for (const action of step.actions) {
      if (!actions.includes(action)) actions.push(action);
    }
  }
  const inherited = member.inheritance?.skill;
  if (inherited && !actions.includes(inherited)) actions.push(inherited);
  return actions;
}

// How many rule slots a member carries: the archive's slots plus the temperament's share.
export function memberSlots(archiveSlots: number, temperament: Temperament): number {
  return archiveSlots + TEMPERAMENTS[temperament].bonusSlots;
}

// Whether the temperament lets the member put the action in a rule.
export function temperamentAllows(temperament: Temperament, action: ActionKind): boolean {
  return !TEMPERAMENTS[temperament].deniedActions.includes(action);
}
