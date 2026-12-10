// The four classes and the party that fights every encounter. Every value is provisional (仮). A class grows
// with the level by the amounts in BATTLE_TUNE.
import type { ClassDef, ClassKind, PartySlot } from './types.ts';

export const CLASSES: Record<ClassKind, ClassDef> = {
  // The front line: it hits hard, but a flying enemy is out of its reach.
  swordsman: {
    hp: 110,
    atk: 20,
    def: 6,
    speed: 12,
    mp: 0,
    spirit: 20,
    attack: 'melee',
  },
  // The back line's physical attacker: it is the one that can bring down a flying enemy.
  archer: {
    hp: 80,
    atk: 19,
    def: 4,
    speed: 11,
    mp: 0,
    spirit: 18,
    attack: 'ranged',
  },
  // The slow caster: its magic passes a tough enemy's guard, and its MP limits the area hit.
  mage: {
    hp: 70,
    atk: 21,
    def: 3,
    speed: 7,
    mp: 30,
    spirit: 0,
    attack: 'magic',
  },
  // The healer: its light attack burns the dark, and its MP carries the healing, the ward and the cleansing light.
  cleric: {
    hp: 70,
    atk: 15,
    def: 3,
    speed: 7,
    mp: 30,
    spirit: 0,
    attack: 'magic',
  },
};

// The same party for every encounter and every gambit: the comparison changes the gambit and the level only.
export const PARTY: readonly PartySlot[] = [
  { classKind: 'swordsman', row: 'front', seat: 1 },
  { classKind: 'swordsman', row: 'front', seat: 2 },
  { classKind: 'archer', row: 'back', seat: 4 },
  { classKind: 'mage', row: 'back', seat: 5 },
];
