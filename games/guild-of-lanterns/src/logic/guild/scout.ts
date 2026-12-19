// The scouts the desk offers: the candidates a seed builds, what each one costs, and the member a hire brings into the
// roster. A candidate is drawn from the same pool as the slots, around the class and level the desk decides. It reads
// the tables and never draws by itself.
import type { ConditionKind } from '../../data/gambits.ts';
import { aptitudeSum, zeroAptitude, type GrowthKind, type MemberAptitude } from '../../data/growth.ts';
import { SCOUT_ROWS, SCOUT_TUNE } from '../../data/guild.ts';
import { MEMBER_GROWTH_POOL } from '../../data/memberPool.ts';
import { CLASS_MASTERY_STEPS, type GuildMember, type Temperament } from '../../data/roster.ts';
import type { ClassKind, Element } from '../../data/types.ts';
import { guildLevelCap } from '../growth.ts';
import { drawLook, emptyTaken, type MemberDrawTaken } from './memberPool.ts';

// One scout waiting at the desk. The level is where the scout starts; the growth cap is how far it may still grow.
export interface ScoutCandidate {
  id: string;
  name: string; // the i18n key of the scout's name
  face: string; // the face the desk shows and the hire keeps
  faceColor: string; // the hair colour of that face

  classKind: ClassKind;
  temperament: Temperament;
  elements?: readonly Element[]; // a scouted mage's attributes; another class leaves it out
  level: number;
  growthKind: GrowthKind;
  growthCap: number;
  aptitude?: MemberAptitude; // the stat lean it brings; missing reads as none
  condition: ConditionKind;
  price: number;
}

// The candidates a seed builds for a guild with this many conquered leagues. The same seed and conquests give the same
// three candidates, so a save and a test can name them. Taken names and faces keep the desk apart from the guild.
export function scoutCandidates(
  seed: number,
  conquered: number,
  taken: MemberDrawTaken = emptyTaken(),
): ScoutCandidate[] {
  const { low, high } = scoutLevelRange(conquered);
  const takenNames = [...taken.names];
  const takenFaces = [...taken.faces];
  const candidates: ScoutCandidate[] = [];
  for (let at = 0; at < SCOUT_TUNE.candidates; at++) {
    const noise = mix(seed, at);
    const classKind = SCOUT_TUNE.classes[noise % SCOUT_TUNE.classes.length]!;
    const level = low + ((noise >>> 4) % (high - low + 1));
    const look = drawLook(seed, `scout-${seed}-${at}`, classKind, { names: takenNames, faces: takenFaces });
    takenNames.push(look.name);
    takenFaces.push(look.face);
    const growthCap = Math.min(MEMBER_GROWTH_POOL.capMax, Math.max(level + 1, look.growthCap));
    const elements = classKind === 'mage' ? scoutElements(seed, at) : undefined;
    candidates.push({
      id: `scout-${seed}-${at}`,
      name: look.name,
      face: look.face,
      faceColor: look.faceColor,
      classKind,
      temperament: look.temperament,
      ...(elements ? { elements } : {}),
      level,
      growthKind: look.growthKind,
      growthCap,
      aptitude: look.aptitude,
      condition: look.condition,
      price: scoutPrice(level, growthCap, look.aptitude),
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

// What a scout costs: the base, its level, the levels it may still grow and the sum of its aptitude.
export function scoutPrice(level: number, growthCap: number, aptitude?: Partial<MemberAptitude>): number {
  const growth = Math.max(0, growthCap - level);
  return Math.round(
    SCOUT_TUNE.price.base +
      SCOUT_TUNE.price.perLevel * level +
      SCOUT_TUNE.price.perGrowth * growth +
      SCOUT_TUNE.price.perAptitude * aptitudeSum(aptitude),
  );
}

// The member a hire puts in the roster. It starts in its class's row and keeps the face, name, temperament, growth and
// condition the desk drew for it.
export function scoutMember(candidate: ScoutCandidate): GuildMember {
  return {
    id: candidate.id,
    classKind: candidate.classKind,
    row: SCOUT_ROWS[candidate.classKind],
    temperament: candidate.temperament,
    ...(candidate.elements ? { elements: candidate.elements } : {}),
    mastery: CLASS_MASTERY_STEPS[candidate.classKind],
    name: candidate.name,
    face: candidate.face,
    faceColor: candidate.faceColor,
    growthKind: candidate.growthKind,
    growthCap: candidate.growthCap,
    aptitude: candidate.aptitude ?? zeroAptitude(),
    condition: candidate.condition,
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
