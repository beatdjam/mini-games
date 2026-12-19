// The draw every member comes from: one seed, a slot or a scout's place, and the names and faces the guild already
// shows. The same seed and the same taken lists give the same person, so a save, a test and a scout's desk can name
// them. It reads the tables and draws only through the hash below.
import {
  FACE_POOL,
  MEMBER_CONDITION_POOL,
  MEMBER_GROWTH_POOL,
  NAME_POOL,
  type FaceGender,
  type PoolFace,
} from '../../data/memberPool.ts';
import { ROSTER, ROSTER_ORDER, type GuildMember, type Temperament } from '../../data/roster.ts';
import type { ConditionKind } from '../../data/gambits.ts';
import { zeroAptitude, type GrowthKind, type MemberAptitude } from '../../data/growth.ts';
import type { ClassKind } from '../../data/types.ts';

// The names and faces the guild already shows. A draw keeps away from them so no guild carries two of a name.
export interface MemberDrawTaken {
  names: readonly string[];
  faces: readonly string[];
}

// The part of a member the draw decides. A slot keeps its class, row and mastery from ROSTER; a scout adds its level
// and price around this.
export interface MemberLook {
  face: string;
  faceColor: string;
  name: string; // the i18n key, "member.name.<key>"
  temperament: Temperament;
  growthKind: GrowthKind;
  growthCap: number;
  aptitude: MemberAptitude;
  condition: ConditionKind;
}

const NAME_PREFIX = 'member.name.';

export function emptyTaken(): MemberDrawTaken {
  return { names: [], faces: [] };
}

// Every name and face the guild's members already show.
export function takenFor(members: Readonly<Record<string, GuildMember>>): MemberDrawTaken {
  return {
    names: Object.values(members).map(member => member.name),
    faces: Object.values(members).map(member => member.face),
  };
}

// The eight slot members a guild draws: the four who start and the four a conquest brings. The starting four are drawn
// first, so the recruits do not change who the guild begins with.
export function guildMembers(seed: number): Record<string, GuildMember> {
  const taken = { names: [] as string[], faces: [] as string[] };
  const members: Record<string, GuildMember> = {};
  for (const id of ROSTER_ORDER) {
    const slot = ROSTER[id]!;
    const look = drawLook(seed, id, slot.classKind, taken);
    taken.names.push(look.name);
    taken.faces.push(look.face);
    members[id] = { ...slot, ...look };
  }
  return members;
}

// Draw one person for a class. `key` keeps a slot's draw apart from a scout's, and taken keeps names and faces unique
// within the guild while the pools last.
export function drawLook(seed: number, key: string, classKind: ClassKind, taken: MemberDrawTaken): MemberLook {
  const base = mix(seed ^ hashKey(key), 0x2c1b3c6d);
  const face = drawFace(base, classKind, taken.faces);
  const faceColor = face.colors[mix(base, 2) % face.colors.length]!;
  const name = drawName(mix(base, 1), classKind, face.gender, taken.names);
  const temperament: Temperament = ((base >>> 8) & 1) === 0 ? 'brave' : 'cautious';
  const kinds = MEMBER_GROWTH_POOL.kinds;
  const growthKind = kinds[(base >>> 12) % kinds.length]!;
  const capSpan = MEMBER_GROWTH_POOL.capMax - MEMBER_GROWTH_POOL.capMin + 1;
  const growthCap = MEMBER_GROWTH_POOL.capMin + ((base >>> 16) % capSpan);
  // The eight slots fix their aptitude in ROSTER; a scout draws it from its own column, after every earlier column.
  const aptitude = ROSTER[key]?.aptitude ?? drawAptitude(mix(base, 3));
  const conditions = MEMBER_CONDITION_POOL[classKind];
  const condition = conditions[(base >>> 24) % conditions.length]!;
  return { face: face.id, faceColor, name, temperament, growthKind, growthCap, aptitude, condition };
}

// Draw an aptitude lean: one or two distinct stats, each with a non-zero share from the pool's values.
function drawAptitude(roll: number): MemberAptitude {
  const pool = MEMBER_GROWTH_POOL.aptitude;
  const values: number[] = [];
  for (let pct: number = pool.minPct; pct <= pool.maxPct; pct += pool.stepPct) if (pct !== 0) values.push(pct);
  const count = pool.minStats + (roll % (pool.maxStats - pool.minStats + 1));
  const stats: (typeof pool.stats)[number][] = [...pool.stats];
  const aptitude = zeroAptitude();
  for (let at = 0; at < count; at++) {
    const pick = mix(roll, at + 1);
    const stat = stats.splice(pick % stats.length, 1)[0]!;
    aptitude[stat] = values[(pick >>> 8) % values.length]!;
  }
  return aptitude;
}

function drawFace(base: number, classKind: ClassKind, takenFaces: readonly string[]): PoolFace {
  const pool = FACE_POOL[classKind];
  const unused = pool.filter(face => !takenFaces.includes(face.id));
  const list = unused.length > 0 ? unused : pool;
  return list[base % list.length]!;
}

function drawName(base: number, classKind: ClassKind, gender: FaceGender, takenNames: readonly string[]): string {
  const unused = NAME_POOL.filter(name => !takenNames.includes(nameKey(name.key)));
  const fits = unused.filter(name => name.gender === gender && name.classes.includes(classKind));
  const sameLook = unused.filter(name => name.gender === gender);
  const list = fits.length > 0 ? fits : sameLook.length > 0 ? sameLook : unused.length > 0 ? unused : NAME_POOL;
  return nameKey(list[base % list.length]!.key);
}

function nameKey(key: string): string {
  return `${NAME_PREFIX}${key}`;
}

// A new guild's seed. It is saved, so every member and every scout's desk stays the same for that guild. A page test
// fixes it, so a reset still builds the members its expectations name.
let seedForTest: number | null = null;

export function setGuildSeedForTest(seed: number | null): void {
  seedForTest = seed;
}

export function newGuildSeed(): number {
  return seedForTest ?? Date.now() >>> 0;
}

function hashKey(key: string): number {
  let value = 0x811c9dc5;
  for (let at = 0; at < key.length; at++) {
    value ^= key.charCodeAt(at);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value >>> 0;
}

// A small integer hash: the same seed and place give the same bit pattern on every machine.
function mix(seed: number, at: number): number {
  let value = (seed ^ Math.imul(at + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}
