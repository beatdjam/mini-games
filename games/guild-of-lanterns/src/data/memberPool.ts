// The pool every member is drawn from: the faces each class may show, the names that fit a class and a look, the
// character condition each class may carry, and the growth a draw may land on. The eight slots keep their class, row,
// attributes and mastery; everything else in a member comes from here. Everything here is provisional (仮).
import type { ConditionKind } from './gambits.ts';
import type { GrowthKind } from './growth.ts';
import type { ClassKind } from './types.ts';

// The look a face shows. The name pool uses it to pick a name that fits.
export type FaceGender = 'male' | 'female';
export type FaceAge = 'young' | 'mature';

export interface PoolFace {
  id: string; // the face's id: the art files are portrait-<id>.png and face-<id>.png
  gender: FaceGender;
  age: FaceAge;
}

// The faces of the eight slots: the pictures the roster has always had. Everything here is provisional (仮).
const SLOT_FACES: readonly PoolFace[] = [
  { id: 'swordsman-1', gender: 'female', age: 'young' },
  { id: 'swordsman-2', gender: 'male', age: 'young' },
  { id: 'swordsman-3', gender: 'male', age: 'mature' },
  { id: 'archer-1', gender: 'female', age: 'young' },
  { id: 'archer-2', gender: 'female', age: 'young' },
  { id: 'mage-1', gender: 'male', age: 'mature' },
  { id: 'mage-2', gender: 'female', age: 'young' },
  { id: 'cleric-1', gender: 'female', age: 'young' },
];

// The scout faces: three looks per class, each with its own hair colour and three recolourings (票2601). The base
// colour takes no suffix. Everything here is provisional (仮).
export const SCOUT_FACES: Readonly<Record<ClassKind, readonly PoolFace[]>> = {
  swordsman: [
    { id: 'scout-swordsman-1', gender: 'female', age: 'young' },
    { id: 'scout-swordsman-1-black', gender: 'female', age: 'young' },
    { id: 'scout-swordsman-1-blond', gender: 'female', age: 'young' },
    { id: 'scout-swordsman-1-silver', gender: 'female', age: 'young' },
    { id: 'scout-swordsman-2', gender: 'male', age: 'young' },
    { id: 'scout-swordsman-2-black', gender: 'male', age: 'young' },
    { id: 'scout-swordsman-2-chestnut', gender: 'male', age: 'young' },
    { id: 'scout-swordsman-2-silver', gender: 'male', age: 'young' },
    { id: 'scout-swordsman-3', gender: 'male', age: 'mature' },
    { id: 'scout-swordsman-3-black', gender: 'male', age: 'mature' },
    { id: 'scout-swordsman-3-chestnut', gender: 'male', age: 'mature' },
    { id: 'scout-swordsman-3-blond', gender: 'male', age: 'mature' },
  ],
  archer: [
    { id: 'scout-archer-1', gender: 'female', age: 'young' },
    { id: 'scout-archer-1-black', gender: 'female', age: 'young' },
    { id: 'scout-archer-1-navy', gender: 'female', age: 'young' },
    { id: 'scout-archer-1-silver', gender: 'female', age: 'young' },
    { id: 'scout-archer-2', gender: 'female', age: 'young' },
    { id: 'scout-archer-2-black', gender: 'female', age: 'young' },
    { id: 'scout-archer-2-chestnut', gender: 'female', age: 'young' },
    { id: 'scout-archer-2-blond', gender: 'female', age: 'young' },
    { id: 'scout-archer-3', gender: 'male', age: 'mature' },
    { id: 'scout-archer-3-chestnut', gender: 'male', age: 'mature' },
    { id: 'scout-archer-3-blond', gender: 'male', age: 'mature' },
    { id: 'scout-archer-3-silver', gender: 'male', age: 'mature' },
  ],
  mage: [
    { id: 'scout-mage-1', gender: 'male', age: 'mature' },
    { id: 'scout-mage-1-black', gender: 'male', age: 'mature' },
    { id: 'scout-mage-1-chestnut', gender: 'male', age: 'mature' },
    { id: 'scout-mage-1-blond', gender: 'male', age: 'mature' },
    { id: 'scout-mage-2', gender: 'female', age: 'young' },
    { id: 'scout-mage-2-black', gender: 'female', age: 'young' },
    { id: 'scout-mage-2-navy', gender: 'female', age: 'young' },
    { id: 'scout-mage-2-blond', gender: 'female', age: 'young' },
    { id: 'scout-mage-3', gender: 'female', age: 'mature' },
    { id: 'scout-mage-3-black', gender: 'female', age: 'mature' },
    { id: 'scout-mage-3-chestnut', gender: 'female', age: 'mature' },
    { id: 'scout-mage-3-navy', gender: 'female', age: 'mature' },
  ],
  cleric: [
    { id: 'scout-cleric-1', gender: 'female', age: 'young' },
    { id: 'scout-cleric-1-black', gender: 'female', age: 'young' },
    { id: 'scout-cleric-1-blond', gender: 'female', age: 'young' },
    { id: 'scout-cleric-1-silver', gender: 'female', age: 'young' },
    { id: 'scout-cleric-2', gender: 'female', age: 'mature' },
    { id: 'scout-cleric-2-chestnut', gender: 'female', age: 'mature' },
    { id: 'scout-cleric-2-blond', gender: 'female', age: 'mature' },
    { id: 'scout-cleric-2-silver', gender: 'female', age: 'mature' },
    { id: 'scout-cleric-3', gender: 'male', age: 'mature' },
    { id: 'scout-cleric-3-black', gender: 'male', age: 'mature' },
    { id: 'scout-cleric-3-chestnut', gender: 'male', age: 'mature' },
    { id: 'scout-cleric-3-red', gender: 'male', age: 'mature' },
  ],
};

// Every face a class may show: the slot's own picture plus the scout pictures.
export const FACE_POOL: Readonly<Record<ClassKind, readonly PoolFace[]>> = {
  swordsman: [...SLOT_FACES.filter(face => face.id.startsWith('swordsman-')), ...SCOUT_FACES.swordsman],
  archer: [...SLOT_FACES.filter(face => face.id.startsWith('archer-')), ...SCOUT_FACES.archer],
  mage: [...SLOT_FACES.filter(face => face.id.startsWith('mage-')), ...SCOUT_FACES.mage],
  cleric: [...SLOT_FACES.filter(face => face.id.startsWith('cleric-')), ...SCOUT_FACES.cleric],
};

// One name a member may be given. The key names the row under "member.name." in the language files. Everything here
// is provisional (仮).
export interface PoolName {
  key: string;
  gender: FaceGender;
  classes: readonly ClassKind[]; // the classes the name fits
}

// The names the draw may give: the eight the roster had and the twelve the desk offered, tagged by the look and the
// classes they fit. Everything here is provisional (仮).
export const NAME_POOL: readonly PoolName[] = [
  { key: 'lisa', gender: 'female', classes: ['swordsman'] },
  { key: 'kou', gender: 'male', classes: ['swordsman', 'archer', 'mage', 'cleric'] },
  { key: 'gai', gender: 'male', classes: ['swordsman', 'mage', 'cleric'] },
  { key: 'yuna', gender: 'female', classes: ['archer'] },
  { key: 'yui', gender: 'female', classes: ['archer', 'cleric'] },
  { key: 'mio', gender: 'female', classes: ['mage'] },
  { key: 'sera', gender: 'female', classes: ['mage'] },
  { key: 'noa', gender: 'female', classes: ['mage', 'cleric'] },
  { key: 'aoi', gender: 'female', classes: ['archer', 'mage', 'cleric'] },
  { key: 'kai', gender: 'male', classes: ['swordsman', 'archer', 'mage', 'cleric'] },
  { key: 'suzu', gender: 'female', classes: ['archer', 'mage', 'cleric'] },
  { key: 'toya', gender: 'male', classes: ['swordsman', 'mage', 'cleric'] },
  { key: 'nagi', gender: 'female', classes: ['swordsman', 'archer', 'mage'] },
  { key: 'hina', gender: 'female', classes: ['archer', 'cleric'] },
  { key: 'fuu', gender: 'male', classes: ['archer', 'mage', 'cleric'] },
  { key: 'ren', gender: 'male', classes: ['swordsman', 'mage', 'cleric'] },
  { key: 'shion', gender: 'female', classes: ['mage', 'cleric'] },
  { key: 'tsumugi', gender: 'female', classes: ['mage', 'cleric'] },
  { key: 'yuu', gender: 'male', classes: ['swordsman', 'archer', 'mage', 'cleric'] },
  { key: 'rin', gender: 'female', classes: ['swordsman', 'archer', 'cleric'] },
];

// The character condition each class may draw. Everything here is provisional (仮).
export const MEMBER_CONDITION_POOL: Readonly<Record<ClassKind, readonly ConditionKind[]>> = {
  swordsman: ['lowestHpEnemy', 'frontAlly', 'toughEnemy'],
  archer: ['lowestHpEnemy', 'enemyTargetingAlly'],
  mage: ['frontAlly', 'lowestHpEnemy'],
  cleric: ['enemyTargetingAlly'],
};

// The growth a draw may land on. The cap is the level the member may never pass. Everything here is provisional (仮).
export const MEMBER_GROWTH_POOL = {
  kinds: ['early', 'normal', 'late'] as readonly GrowthKind[],
  capMin: 24,
  capMax: 30,
} as const;
