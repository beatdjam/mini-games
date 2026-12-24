// Reads the facilities' stages and the training hall: the teachers, their apprentices and the inheritances being passed.
import type { ActionKind } from '../../../data/gambits.ts';
import { FACILITY_TUNE, INHERITANCE_TUNE, type FacilityKind, type InheritanceKind } from '../../../data/guild.ts';
import type { ActiveInheritance } from '../../arena.ts';
import { ACTION_KINDS } from '../page.ts';
import { clampCount, isString, readNumber, unique } from './values.ts';

// The stage a facility stands at, held to its table's last stage.
export function readFacilityStage(raw: unknown, kind: FacilityKind): number {
  return clampCount(raw, 0, FACILITY_TUNE[kind].costs.length);
}

// The teachers at the training hall: members of the roster, once each, up to the place the hall holds.
export function readTeachers(raw: unknown, roster: readonly string[], cap: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique)
    .slice(0, cap);
}

// The apprentice under each teacher: a member of the roster, not a teacher and not someone else's apprentice.
export function readApprentices(
  raw: unknown,
  teachers: readonly string[],
  roster: readonly string[],
): Record<string, string> {
  const apprentices: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return apprentices;
  const used = new Set<string>();
  for (const teacher of teachers) {
    const id = (raw as Record<string, unknown>)[teacher];
    if (!isString(id) || !roster.includes(id)) continue;
    if (id === teacher || teachers.includes(id) || used.has(id)) continue;
    apprentices[teacher] = id;
    used.add(id);
  }
  return apprentices;
}

// The inheritance each teacher is passing now: only a teacher with an apprentice keeps one, and a stage past the last
// one or a missing skill pick is dropped.
export function readInheritances(
  raw: unknown,
  apprentices: Readonly<Record<string, string>>,
): Record<string, ActiveInheritance> {
  const inheritances: Record<string, ActiveInheritance> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return inheritances;
  const saved = raw as Record<string, unknown>;
  for (const teacher of Object.keys(apprentices)) {
    const entry = saved[teacher];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const value = entry as Record<string, unknown>;
    if (typeof value.kind !== 'string' || !(INHERITANCE_TUNE.kinds as readonly string[]).includes(value.kind)) {
      continue;
    }
    const kind = value.kind as InheritanceKind;
    const stage = readNumber(value.stage);
    const rounds = readNumber(value.rounds);
    if (stage === null || rounds === null) continue;
    if (stage < 0 || stage >= INHERITANCE_TUNE.stages) continue;
    if (rounds < 0 || rounds >= INHERITANCE_TUNE.roundsPerStage) continue;
    let pick: ActionKind | undefined;
    if (kind === 'skill') {
      if (typeof value.pick !== 'string' || !(ACTION_KINDS as readonly string[]).includes(value.pick)) continue;
      pick = value.pick as ActionKind;
    }
    inheritances[teacher] = {
      kind,
      stage: Math.floor(stage),
      rounds: Math.floor(rounds),
      ...(pick ? { pick } : {}),
    };
  }
  return inheritances;
}

// How many apprentices each teacher has taken on in all, held to the table's limit.
export function readInheritanceTaught(raw: unknown, roster: readonly string[]): Record<string, number> {
  const taught: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return taught;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!roster.includes(id)) continue;
    const count = clampCount(value, 0, INHERITANCE_TUNE.teacherApprentices);
    if (count > 0) taught[id] = count;
  }
  return taught;
}
