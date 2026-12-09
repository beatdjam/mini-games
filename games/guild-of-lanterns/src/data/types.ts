// The kinds this prototype knows. Everything is provisional: the battle is run without a page, to compare
// gambits with levels.

export type Side = 'ally' | 'enemy';

// The two rows of a line. A melee attack reaches the back row only while the front row is empty.
export type Row = 'front' | 'back';

export type ClassKind = 'swordsman' | 'archer' | 'mage';

export type AttackKind = 'melee' | 'ranged' | 'magic';

// The traits that make an enemy answer a different gambit. An enemy may have more than one.
export type EnemyTrait = 'flying' | 'healer' | 'tough' | 'horde';

export type EnemyKind = 'grunt' | 'wolf' | 'harpy' | 'shaman' | 'golem' | 'brute';

export type EncounterId = 'field' | 'sky' | 'pack' | 'guard' | 'mixed' | 'brute';

export type DungeonId = 'forest';

export interface ClassDef {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  attack: AttackKind;
}

export interface PartySlot {
  classKind: ClassKind;
  row: Row;
}

export interface EnemyDef {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  attack: AttackKind;
  reach: number; // how far its normal attack reaches, counted by ROW_REACH
  traits: readonly EnemyTrait[];
}

export interface EnemySpawn {
  kind: EnemyKind;
  row: Row;
}

export interface EncounterDef {
  name: string;
  enemies: readonly EnemySpawn[];
}

// A dungeon is an ordered list of floors. Each floor is one encounter, and a deeper floor uses a harder
// combination of enemies.
export interface DungeonDef {
  name: string;
  floors: readonly EncounterId[];
}
