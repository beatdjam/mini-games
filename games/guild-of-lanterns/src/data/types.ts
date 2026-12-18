// The kinds this prototype knows. Everything is provisional: the battle is run without a page, to compare
// gambits with levels.

export type Side = 'ally' | 'enemy';

// The two rows of a line. A melee attack reaches the back row only while the front row is empty.
export type Row = 'front' | 'back';

// The six seats a party lines up in: 1-3 in the front row and 4-6 in the back row.
export type Seat = 1 | 2 | 3 | 4 | 5 | 6;

export type ClassKind = 'swordsman' | 'archer' | 'mage' | 'cleric';

export type AttackKind = 'melee' | 'ranged' | 'magic';

// The traits that make an enemy answer a different gambit. An enemy may have more than one.
export type EnemyTrait = 'flying' | 'healer' | 'tough';

// The attributes. Fire, water, wind, earth and light are the party's; dark is the enemy's own.
export type Element = 'fire' | 'water' | 'wind' | 'earth' | 'light' | 'dark';

export type EnemyKind =
  'grunt' | 'wolf' | 'harpy' | 'shaman' | 'golem' | 'brute' | 'undead' | 'storm' | 'revenant' | 'sniper' | 'forestLord';

export type EncounterId = 'field' | 'sky' | 'pack' | 'guard' | 'mixed' | 'brute' | 'gale' | 'crypt' | 'ambush' | 'lord';

export type BossId = 'forestLord';

export type DungeonId = 'forest' | 'cave' | 'catacomb';

// Where a party the guild keeps goes: a dungeon, or the arena's own party.
export type PartyDestination = DungeonId | 'arena';

export interface ClassDef {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number; // swordsman and archer spend this on their skills; the mage keeps MP
  attack: AttackKind;
}

export interface PartySlot {
  classKind: ClassKind;
  row: Row;
  seat?: Seat; // the seat in the line; left out, the slot's place fills the rows in order
}

export interface EnemyDef {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  attack: AttackKind;
  reach: number; // how far its normal attack reaches, counted by ROW_REACH
  element: Element | null; // an enemy may have no attribute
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
// combination of enemies. Every dungeon has its own battle level and the league whose conquest opens it.
export interface DungeonDef {
  name: string;
  level: number; // the dungeon's own level: the default dive level, its rewards and its rescue price
  floorLevels: readonly number[]; // the level each floor's battle runs at, from the first
  openLeague: string; // the league id whose conquest opens the dungeon
  floors: readonly EncounterId[];
}

export type OmenKind = 'flying' | 'tough' | 'horde' | 'lord';
