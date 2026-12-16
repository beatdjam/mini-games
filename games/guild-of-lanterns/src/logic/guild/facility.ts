// The facilities and the people they hold: the barracks opens places in the roster, the war room one more party, the
// training hall takes teachers, and each teacher trains one apprentice. It reads the tables and never draws.
import { APPRENTICE_TUNE, FACILITY_TUNE, type FacilityKind, type FacilityStageCost } from '../../data/guild.ts';
import { clampExperience, memberLevelCap } from '../growth.ts';
import { normalizeFormation } from './party.ts';
import { divingMemberIds, memberDef, memberLevel, readyMemberIds, type GuildProgress } from './progress.ts';
import { memberAtPersonalCap } from './roster.ts';

export type { FacilityKind };

// The stage a facility stands at. A new guild has built none of them.
export function facilityStage(progress: GuildProgress, kind: FacilityKind): number {
  if (kind === 'barracks') return progress.barracksStage;
  if (kind === 'warRoom') return progress.warRoomStage;
  return progress.trainingStage;
}

// What the next stage of a facility asks, or null when it already stands at the last stage of its table.
export function facilityCost(progress: GuildProgress, kind: FacilityKind): FacilityStageCost | null {
  return FACILITY_TUNE[kind].costs[facilityStage(progress, kind)] ?? null;
}

// Whether the training hall is open. It opens when a member first reaches its own growth cap; the guild remembers that,
// so it stays open after that member leaves.
export function trainingHallOpen(progress: GuildProgress): boolean {
  if (progress.trainingOpen || progress.trainingStage > 0) return true;
  return progress.roster.some(id => memberAtPersonalCap(progress, id));
}

// Remember that the training hall is open.
export function openTrainingHall(progress: GuildProgress): boolean {
  if (trainingHallOpen(progress)) progress.trainingOpen = true;
  return progress.trainingOpen;
}

// Build or extend a facility: the guild pays the next stage's money and materials, and the stage opens. A guild
// without the price, a facility already at its last stage, or a training hall still closed is refused.
export function buildFacility(progress: GuildProgress, kind: FacilityKind): boolean {
  if (kind === 'training' && !trainingHallOpen(progress)) return false;
  const cost = facilityCost(progress, kind);
  if (!cost) return false;
  if (progress.money < cost.money || progress.materials < cost.materials) return false;
  progress.money -= cost.money;
  progress.materials -= cost.materials;
  if (kind === 'barracks') progress.barracksStage++;
  else if (kind === 'warRoom') progress.warRoomStage++;
  else progress.trainingStage++;
  return true;
}

// The teachers the training hall holds: one more for each stage built.
export function teacherCap(progress: GuildProgress): number {
  return progress.trainingStage * FACILITY_TUNE.training.placesPerStage;
}

// Whether the member may teach: in the guild, retired or grown to its own cap, and not out on a dive, stranded or
// waiting for a revive.
export function teacherEligible(progress: GuildProgress, id: string): boolean {
  if (!progress.roster.includes(id)) return false;
  if (!progress.retired.includes(id) && !memberAtPersonalCap(progress, id)) return false;
  if (divingMemberIds(progress).includes(id)) return false;
  if (progress.stranded[id] || progress.downed.includes(id)) return false;
  return true;
}

// Put a member at the training hall as a teacher. A member who does not qualify, is already teaching, or arrives when
// every place is taken is refused. A teacher leaves the party.
export function appointTeacher(progress: GuildProgress, id: string): boolean {
  if (!teacherEligible(progress, id)) return false;
  if (progress.teachers.includes(id)) return false;
  if (progress.teachers.length >= teacherCap(progress)) return false;
  if (apprenticeOf(progress, id) !== null) return false;
  progress.teachers.push(id);
  normalizeFormation(progress);
  return true;
}

// Take a member out of the training hall. Its apprentice leaves the hall with it.
export function removeTeacher(progress: GuildProgress, id: string): boolean {
  const at = progress.teachers.indexOf(id);
  if (at < 0) return false;
  progress.teachers.splice(at, 1);
  delete progress.apprentices[id];
  return true;
}

// Let a teacher's apprentice go. The apprentice returns to the bench.
export function removeApprentice(progress: GuildProgress, teacherId: string): boolean {
  if (!progress.apprentices[teacherId]) return false;
  delete progress.apprentices[teacherId];
  return true;
}

// The teacher a member apprentices under, or null when it is nobody's apprentice.
export function apprenticeOf(progress: GuildProgress, id: string): string | null {
  for (const [teacher, apprentice] of Object.entries(progress.apprentices)) {
    if (apprentice === id) return teacher;
  }
  return null;
}

// Put a member under a teacher. The teacher must be at the training hall and still hold a free place, and the member
// must be ready to go out and not already someone's apprentice or a teacher. An apprentice leaves the party.
export function appointApprentice(progress: GuildProgress, teacherId: string, id: string): boolean {
  if (!progress.teachers.includes(teacherId)) return false;
  if (!readyMemberIds(progress).includes(id)) return false;
  if (progress.apprentices[teacherId]) return false;
  progress.apprentices[teacherId] = id;
  normalizeFormation(progress);
  return true;
}

// The experience one finished dive or match teaches an apprentice: the base, and the teacher's level on top.
export function apprenticeExperience(teacherLevel: number): number {
  return APPRENTICE_TUNE.expBase + APPRENTICE_TUNE.expPerTeacherLevel * Math.max(1, Math.floor(teacherLevel));
}

// Teach every apprentice once, for a dive or a match that just ended. An apprentice stops at the guild's cap and its
// own, and the rest of the lesson is dropped.
export function trainApprentices(progress: GuildProgress): void {
  for (const [teacherId, id] of Object.entries(progress.apprentices)) {
    if (!progress.roster.includes(teacherId) || !progress.roster.includes(id)) continue;
    const def = memberDef(progress, id);
    if (!def) continue;
    const cap = memberLevelCap(progress.conquered.length, id, def);
    const exp = apprenticeExperience(memberLevel(progress, teacherId));
    progress.memberExp[id] = clampExperience((progress.memberExp[id] ?? 0) + exp, cap);
  }
}
