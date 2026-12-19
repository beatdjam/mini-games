// The facilities and the people they hold: the barracks opens places in the roster, the war room one more party, the
// training hall takes teachers, and each teacher trains one apprentice. It reads the tables and never draws.
import { t } from '@engine/core/index.ts';
import {
  APPRENTICE_TUNE,
  FACILITY_TUNE,
  INHERITANCE_TUNE,
  type FacilityKind,
  type FacilityStageCost,
  type InheritanceKind,
  type MemberInheritance,
} from '../../data/guild.ts';
import { actionAllowed, type ActionKind } from '../../data/gambits.ts';
import { zeroAptitude } from '../../data/growth.ts';
import {
  memberElementAllowed,
  memberInheritanceCount,
  memberMasteryActions,
  temperamentAllows,
  type GuildMember,
} from '../../data/roster.ts';
import { elementOfAction } from '../elements.ts';
import { clampExperience, memberLevelCap } from '../growth.ts';
import { normalizeFormation } from './party.ts';
import {
  divingMemberIds,
  memberDef,
  memberLevel,
  memberPersonalCapOf,
  memberRank,
  readyMemberIds,
  type GuildProgress,
} from './progress.ts';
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
  delete progress.inheritances[id];
  return true;
}

// Let a teacher's apprentice go. The apprentice returns to the bench.
export function removeApprentice(progress: GuildProgress, teacherId: string): boolean {
  if (!progress.apprentices[teacherId]) return false;
  delete progress.apprentices[teacherId];
  delete progress.inheritances[teacherId];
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

// Whether the action is one the member could use at all: its class, temperament and attributes allow it.
function inheritableAction(member: GuildMember, action: ActionKind): boolean {
  if (!actionAllowed(member.classKind, action) || !temperamentAllows(member.temperament, action)) return false;
  const element = elementOfAction(action);
  return element === null || memberElementAllowed(member, element);
}

// Why a teacher cannot pass this kind on to an apprentice, or null when it can.
export type InheritanceBlock = 'teacherFull' | 'alreadyReceived' | 'apprenticeFull' | 'noSkill';

export function inheritanceBlock(
  progress: GuildProgress,
  teacherId: string,
  apprenticeId: string,
  kind: InheritanceKind,
): InheritanceBlock | null {
  if ((progress.inheritanceTaught[teacherId] ?? 0) >= INHERITANCE_TUNE.teacherApprentices) return 'teacherFull';
  const received = memberDef(progress, apprenticeId)?.inheritance;
  if (kind === 'ability' && received?.ability) return 'alreadyReceived';
  if (kind === 'skill' && received?.skill) return 'alreadyReceived';
  if (kind === 'condition' && received?.condition) return 'alreadyReceived';
  if (memberInheritanceCount(received) >= INHERITANCE_TUNE.apprenticeInheritances) return 'apprenticeFull';
  if (kind === 'skill' && inheritanceSkillChoices(progress, teacherId, apprenticeId).length === 0) return 'noSkill';
  return null;
}

// The percentage one ability inheritance hands down: the teacher's personal cap times the table's share, halved for
// each generation the teacher already carries.
export function inheritanceAbilityPct(progress: GuildProgress, teacherId: string): number {
  const teacher = memberDef(progress, teacherId);
  const generation = memberInheritanceCount(teacher?.inheritance);
  const cap = memberPersonalCapOf(progress, teacherId);
  return (
    ((cap * INHERITANCE_TUNE.ability.pctOfCap) / 100) * Math.pow(INHERITANCE_TUNE.ability.generationMul, generation)
  );
}

// The skills a teacher may pass to an apprentice: the teacher's learned mastery skills that the apprentice can use.
export function inheritanceSkillChoices(
  progress: GuildProgress,
  teacherId: string,
  apprenticeId: string,
): ActionKind[] {
  const teacher = memberDef(progress, teacherId);
  const apprentice = memberDef(progress, apprenticeId);
  if (!teacher || !apprentice) return [];
  return memberMasteryActions(teacher, memberRank(progress, teacherId)).filter(action =>
    inheritableAction(apprentice, action),
  );
}

// The skill a teacher may pass: the pick it names, or its first learned skill the apprentice can use.
function inheritedSkillPick(
  progress: GuildProgress,
  teacherId: string,
  apprentice: GuildMember,
  pick?: ActionKind,
): ActionKind | null {
  const teacher = memberDef(progress, teacherId);
  if (!teacher) return null;
  const learned = memberMasteryActions(teacher, memberRank(progress, teacherId));
  if (learned.length === 0) return null;
  if (pick !== undefined) return learned.includes(pick) && inheritableAction(apprentice, pick) ? pick : null;
  return learned.find(action => inheritableAction(apprentice, action)) ?? learned[0] ?? null;
}

// Put a member under a teacher and choose what the teacher passes on: an ability, a skill or a condition. A teacher may
// take on only `teacherApprentices` apprentices in all, and an apprentice may receive only `apprenticeInheritances`
// inheritances and never the same kind twice. The progress starts at no stage and no rounds.
export function startInheritance(
  progress: GuildProgress,
  teacherId: string,
  apprenticeId: string,
  kind: InheritanceKind,
  pick?: ActionKind,
): boolean {
  if (!INHERITANCE_TUNE.kinds.includes(kind)) return false;
  if (!progress.teachers.includes(teacherId)) return false;
  const teacher = memberDef(progress, teacherId);
  const apprentice = memberDef(progress, apprenticeId);
  if (!teacher || !apprentice || teacherId === apprenticeId) return false;
  const current = progress.apprentices[teacherId];
  if (current && current !== apprenticeId) return false;
  if (progress.inheritances[teacherId]) return false;
  if ((progress.inheritanceTaught[teacherId] ?? 0) >= INHERITANCE_TUNE.teacherApprentices) return false;
  const received = apprentice.inheritance;
  if (memberInheritanceCount(received) >= INHERITANCE_TUNE.apprenticeInheritances) return false;
  if (kind === 'ability' && received?.ability) return false;
  if (kind === 'skill' && received?.skill) return false;
  if (kind === 'condition' && received?.condition) return false;
  let skill: ActionKind | undefined;
  if (kind === 'skill') {
    const resolved = inheritedSkillPick(progress, teacherId, apprentice, pick);
    if (!resolved) return false;
    skill = resolved;
  }
  if (!current && !appointApprentice(progress, teacherId, apprenticeId)) return false;
  progress.inheritances[teacherId] = {
    kind,
    stage: 0,
    rounds: 0,
    ...(skill ? { pick: skill } : {}),
  };
  progress.inheritanceTaught[teacherId] = (progress.inheritanceTaught[teacherId] ?? 0) + 1;
  return true;
}

// Hand the finished inheritance to the apprentice: the ability from the teacher's cap, the chosen skill or the
// teacher's condition, and one more level of personal cap for the generation. The personal cap stops at its ceiling.
function grantInheritance(
  progress: GuildProgress,
  teacherId: string,
  apprenticeId: string,
  kind: InheritanceKind,
  pick?: ActionKind,
): void {
  const teacher = memberDef(progress, teacherId);
  const apprentice = memberDef(progress, apprenticeId);
  if (!teacher || !apprentice) return;
  const generation = memberInheritanceCount(teacher.inheritance);
  const inheritance: MemberInheritance = { ...(apprentice.inheritance ?? {}) };
  if (kind === 'ability') {
    const pct = inheritanceAbilityPct(progress, teacherId);
    const ability = zeroAptitude();
    for (const stat of INHERITANCE_TUNE.ability.stats) ability[stat] = pct;
    inheritance.ability = ability;
  } else if (kind === 'skill') {
    if (!pick) return;
    inheritance.skill = pick;
  } else {
    inheritance.condition = teacher.condition;
  }
  inheritance.from = { ...(apprentice.inheritance?.from ?? {}), [kind]: teacher.name };
  apprentice.inheritance = inheritance;
  if (memberAtPersonalCap(progress, teacherId)) {
    const boost = Math.max(
      INHERITANCE_TUNE.capBoost.from,
      Math.min(INHERITANCE_TUNE.capBoost.to, INHERITANCE_TUNE.capBoost.from + generation),
    );
    apprentice.growthCap = Math.min(INHERITANCE_TUNE.capBoost.max, apprentice.growthCap + boost);
  }
}

// The experience one finished dive or match teaches an apprentice: the base, and the teacher's level on top.
export function apprenticeExperience(teacherLevel: number): number {
  return APPRENTICE_TUNE.expBase + APPRENTICE_TUNE.expPerTeacherLevel * Math.max(1, Math.floor(teacherLevel));
}

// Teach every apprentice once, for a dive or a match that just ended. An apprentice stops at the guild's cap and its
// own, and the rest of the lesson is dropped. The same event counts one round towards the teacher's inheritance; every
// `roundsPerStage` rounds opens a stage, and the last stage hands the inheritance over and frees the teacher's place.
export function trainApprentices(progress: GuildProgress): void {
  for (const [teacherId, id] of Object.entries(progress.apprentices)) {
    if (!progress.roster.includes(teacherId) || !progress.roster.includes(id)) continue;
    const def = memberDef(progress, id);
    if (!def) continue;
    const cap = memberLevelCap(progress.conquered.length, id, def);
    const exp = apprenticeExperience(memberLevel(progress, teacherId));
    progress.memberExp[id] = clampExperience((progress.memberExp[id] ?? 0) + exp, cap);
    const active = progress.inheritances[teacherId];
    if (!active) continue;
    active.rounds++;
    if (active.rounds < INHERITANCE_TUNE.roundsPerStage) continue;
    active.rounds = 0;
    active.stage++;
    if (active.stage < INHERITANCE_TUNE.stages) continue;
    grantInheritance(progress, teacherId, id, active.kind, active.pick);
    const teacher = memberDef(progress, teacherId);
    if (teacher) progress.homeInheritanceFact = inheritanceDoneFact(teacher, def, active.kind, active.pick);
    delete progress.inheritances[teacherId];
    delete progress.apprentices[teacherId];
  }
}

// The home board's one line when an inheritance is handed over.
function inheritanceDoneFact(
  teacher: GuildMember,
  apprentice: GuildMember,
  kind: InheritanceKind,
  pick?: ActionKind,
): string {
  const names = { apprentice: t(apprentice.name), teacher: t(teacher.name) };
  if (kind === 'ability') return t('guild.inheritance.completeAbility', names);
  if (kind === 'skill')
    return t('guild.inheritance.completeSkill', { ...names, skill: t(`action.${pick ?? 'attack'}`) });
  return t('guild.inheritance.completeCondition', {
    ...names,
    condition: t(`condition.${teacher.condition}`),
  });
}
