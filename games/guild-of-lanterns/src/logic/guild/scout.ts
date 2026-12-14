// The scouts the desk offers: the candidates a seed builds, what each one costs, and the member a hire brings into the
// roster. It reads the tables and never draws.
import { GROWTH_TUNE, type GrowthKind } from '../../data/growth.ts';
import { SCOUT_ROWS, SCOUT_TUNE } from '../../data/guild.ts';
import type { GuildMember, Temperament } from '../../data/roster.ts';
import type { ClassKind, Element } from '../../data/types.ts';
import { guildLevelCap } from '../growth.ts';

// One scout waiting at the desk. The level is where the scout starts; the growth cap is how far it may still grow.
export interface ScoutCandidate {
  id: string;
  name: string; // the i18n key of the scout's name
  classKind: ClassKind;
  temperament: Temperament;
  elements?: readonly Element[]; // a scouted mage's attributes; another class leaves it out
  level: number;
  growthKind: GrowthKind;
  growthCap: number;
  price: number;
}

// The candidates a seed builds for a guild with this many conquered leagues. The same seed and conquests give the same
// three candidates, so a save and a test can name them.
export function scoutCandidates(seed: number, conquered: number): ScoutCandidate[] {
  const { low, high } = scoutLevelRange(conquered);
  const nameBase = mix(seed, 0x51ed270b) % SCOUT_TUNE.names.length;
  const candidates: ScoutCandidate[] = [];
  for (let at = 0; at < SCOUT_TUNE.candidates; at++) {
    const noise = mix(seed, at);
    const classKind = SCOUT_TUNE.classes[noise % SCOUT_TUNE.classes.length]!;
    const level = low + ((noise >>> 4) % (high - low + 1));
    const growthKind = SCOUT_TUNE.growthKinds[(noise >>> 8) % SCOUT_TUNE.growthKinds.length]!;
    const growthCap = Math.min(
      GROWTH_TUNE.maxLevel,
      level + 1 + ((noise >>> 12) % Math.max(1, GROWTH_TUNE.maxLevel - level)),
    );
    const temperament: Temperament = (noise >>> 20) % 2 === 0 ? 'brave' : 'cautious';
    const name = SCOUT_TUNE.names[(nameBase + at) % SCOUT_TUNE.names.length]!;
    const elements = classKind === 'mage' ? scoutElements(seed, at) : undefined;
    candidates.push({
      id: `scout-${seed}-${at}`,
      name,
      classKind,
      temperament,
      ...(elements ? { elements } : {}),
      level,
      growthKind,
      growthCap,
      price: scoutPrice(level, growthCap),
    });
  }
  return candidates;
}

// The window a candidate's level comes from: the league's lower bound up to a little below the guild's cap.
export function scoutLevelRange(conquered: number): { low: number; high: number } {
  const cap = guildLevelCap(conquered);
  const low = Math.max(SCOUT_TUNE.minLevel, conquered > 0 ? guildLevelCap(conquered - 1) : SCOUT_TUNE.minLevel);
  const high = Math.max(low, cap - SCOUT_TUNE.levelBelowGuildCap);
  return { low, high };
}

// What a scout costs: the base, its level and the levels it may still grow.
export function scoutPrice(level: number, growthCap: number): number {
  const growth = Math.max(0, growthCap - level);
  return Math.round(SCOUT_TUNE.price.base + SCOUT_TUNE.price.perLevel * level + SCOUT_TUNE.price.perGrowth * growth);
}

// The member a hire puts in the roster. It starts in its class's row, uses the class's conditions and keeps a plain
// attack, and carries no portrait: the screen shows the class emblem in its place.
export function scoutMember(candidate: ScoutCandidate): GuildMember {
  return {
    id: candidate.id,
    classKind: candidate.classKind,
    row: SCOUT_ROWS[candidate.classKind],
    temperament: candidate.temperament,
    ...(candidate.elements ? { elements: candidate.elements } : {}),
    name: candidate.name,
    growthKind: candidate.growthKind,
    growthCap: candidate.growthCap,
    portrait: '',
  };
}

// Two distinct attributes for a scouted mage, drawn from the table's list.
function scoutElements(seed: number, at: number): Element[] {
  const pool = [...SCOUT_TUNE.elements];
  const picked: Element[] = [];
  for (let index = 0; index < SCOUT_TUNE.mageElements && pool.length > 0; index++) {
    const draw = mix(seed ^ 0x2545f491, at * 16 + index) % pool.length;
    picked.push(pool.splice(draw, 1)[0]!);
  }
  return picked;
}

// A small integer hash: the same seed and place give the same bit pattern on every machine.
function mix(seed: number, at: number): number {
  let value = (seed ^ Math.imul(at + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}
