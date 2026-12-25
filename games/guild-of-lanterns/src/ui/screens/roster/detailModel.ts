// The detail panel's choices, for a member of the guild and for a scout still at the desk.
import { t } from '@engine/core/index.ts';
import type { EquipmentBonus } from '../../../data/equipment.ts';
import type { ActionKind, ConditionKind } from '../../../data/gambits.ts';
import {
  APTITUDE_STATS,
  zeroAptitude,
  type AptitudeStat,
  type GrowthKind,
  type MemberAptitude,
} from '../../../data/growth.ts';
import { memberConditionKinds, type GuildMember } from '../../../data/roster.ts';
import {
  divingMemberIds,
  guildParts,
  memberActions,
  memberAtPersonalCap,
  memberDef,
  memberEquipmentBonus,
  memberGrowth,
  memberLevelProgress,
  memberPersonalCapOf,
  memberRank,
  rosterCap,
  rosterFull,
  type GuildProgress,
} from '../../../logic/arena.ts';
import { experienceForLevel, guildLevelCap, levelProgress } from '../../../logic/growth.ts';
import { scoutMember } from '../../../logic/guild/scout.ts';
import { conquestsUntilRank, masteryRankCap, newMasteryActions } from '../../../logic/mastery.ts';
import { describeAction, describeCondition } from '../../describe.ts';
import {
  activeInheritanceOf,
  inheritanceProgressText,
  inheritanceWhatLabel,
  receivedInheritanceRows,
  type ReceivedInheritanceRow,
} from '../../inheritance.ts';
import { memberNameText } from '../../members.ts';
import { skillActions } from '../../parts/chips.ts';
import { shortageReason } from '../../reasons.ts';
import { makeCondition } from '../../save.ts';
import { memberEquipmentSlots, type RosterEquipmentSlotModel } from './equipmentModel.ts';
import { memberStatRowsFor, type RosterStatModel } from './stats.ts';

export interface RosterSkillModel {
  action: ActionKind;
  name: string;
  effect: string;
}

export interface RosterConditionModel {
  kind: ConditionKind;
  name: string;
  hint: string;
}

export interface RosterFutureSkillModel {
  rank: number;
  conquests: number;
}

// One ability a member leans toward (▲) or away from (▼); the percentage itself stays on the mark's title.
export interface AptitudeMarkModel {
  stat: AptitudeStat;
  text: string;
  hint: string;
  direction: 'up' | 'down';
}

// The ability leans a member carries, in the order the numbers are listed. A stat with no lean gets no mark.
export function aptitudeMarkModels(aptitude: Partial<MemberAptitude> | undefined): AptitudeMarkModel[] {
  const marks: AptitudeMarkModel[] = [];
  for (const stat of APTITUDE_STATS) {
    const pct = aptitude?.[stat] ?? 0;
    if (pct === 0) continue;
    const direction = pct > 0 ? 'up' : 'down';
    marks.push({
      stat,
      text: `${t(`guild.stat.${stat}`)} ${pct > 0 ? '▲' : '▼'}`,
      hint: `${pct > 0 ? '+' : ''}${pct}%`,
      direction,
    });
  }
  return marks;
}

// The hire button a scout's detail carries before the guild takes the scout in.
export interface RosterHireModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterInheritanceModel {
  progress: string | null;
  what: string | null;
  received: ReceivedInheritanceRow[];
}

// The detail panel's content: the member's level against its caps, its growth, its experience band, its numbers, the
// skills it holds and the ones still to come, and the conditions it carries. A scout waiting at the desk has no
// experience band yet and carries the hire button instead.
export interface RosterDetailModel {
  id: string;
  name: string;
  face: string;
  faceColor: string;
  classKind: GuildMember['classKind'];
  level: number;
  cap: number;
  personalCap: number;
  atPersonalCap: boolean;
  growth: GrowthKind;
  growthName: string;
  aptitude: AptitudeMarkModel[];
  personalCapBelowGuild: boolean;
  expInto: number;
  expNeed: number;
  expAtCap: boolean;
  expRatio: number;
  stats: RosterStatModel[];
  equipment: RosterEquipmentSlotModel[] | null;
  equipmentReason: string | null; // why the equipment cannot be changed now
  skills: RosterSkillModel[];
  selected: ActionKind | null;
  effect: string | null;
  conditions: RosterConditionModel[];
  inheritance: RosterInheritanceModel;
  future: RosterFutureSkillModel[];
  preHire: boolean;
  hire: RosterHireModel | null;
}

// The detail panel's choices: the member's level against the guild's and its own cap, the pace it grows at, how far its
// experience has come, its numbers, the skills it holds and the ones still to come, and the conditions it carries. A
// learned skill keeps its one-line effect; a skill still to come keeps only its rank's conquest count. A scout waiting
// at the desk carries the same detail before hiring, with the hire button in place of the experience band.
export function rosterDetailModel(
  arena: GuildProgress,
  id: string,
  selectedSkill: ActionKind | null,
  opponentCount: number,
): RosterDetailModel | null {
  const member = memberDef(arena, id);
  if (member) {
    const path = memberLevelProgress(arena, id);
    const kind = memberGrowth(arena, id);
    const personalCap = memberPersonalCapOf(arena, id);
    return detailModelFrom(arena, {
      member,
      rank: memberRank(arena, id),
      level: path.level,
      cap: path.cap,
      guildCap: guildLevelCap(arena.conquered.length),
      personalCap,
      atPersonalCap: memberAtPersonalCap(arena, id),
      growth: kind,
      expInto: path.into,
      expNeed: path.need,
      expAtCap: path.atCap,
      expRatio: path.need > 0 ? Math.max(0, Math.min(1, path.into / path.need)) : 1,
      equipment: memberEquipmentSlots(arena, member),
      equipmentReason: divingMemberIds(arena).includes(id) ? t('reason.equipDiving') : null,
      equipmentBonus: memberEquipmentBonus(arena, id),
      selectedSkill,
      opponentCount,
      preHire: false,
      hire: null,
    });
  }
  const candidate = arena.scouts.find(scout => scout.id === id);
  if (!candidate) return null;
  const scout = scoutMember(candidate);
  const rank = masteryRankCap(arena.conquered.length);
  const guildCap = guildLevelCap(arena.conquered.length);
  const personalCap = candidate.growthCap;
  const cap = Math.min(guildCap, personalCap);
  const path = levelProgress(experienceForLevel(candidate.level), cap);
  const full = rosterFull(arena);
  const hire: RosterHireModel = {
    label: t('guild.scoutHire'),
    disabled: full || arena.money < candidate.price,
    reason: shortageReason({
      money: { have: arena.money, need: candidate.price },
      roster: { count: arena.roster.length, cap: rosterCap(arena) },
    }),
  };
  return detailModelFrom(arena, {
    member: scout,
    rank,
    level: path.level,
    cap: path.cap,
    guildCap,
    personalCap,
    atPersonalCap: path.level >= personalCap,
    growth: candidate.growthKind,
    expInto: path.into,
    expNeed: path.need,
    expAtCap: path.atCap,
    expRatio: path.need > 0 ? Math.max(0, Math.min(1, path.into / path.need)) : 1,
    equipment: null,
    equipmentReason: null,
    equipmentBonus: null,
    selectedSkill,
    opponentCount,
    preHire: true,
    hire,
  });
}

interface RosterDetailInput {
  member: GuildMember;
  rank: number;
  level: number;
  cap: number;
  guildCap: number;
  personalCap: number;
  atPersonalCap: boolean;
  growth: GrowthKind;
  expInto: number;
  expNeed: number;
  expAtCap: boolean;
  expRatio: number;
  equipment: RosterEquipmentSlotModel[] | null;
  equipmentReason: string | null; // why the equipment cannot be changed now
  equipmentBonus: EquipmentBonus | null;
  selectedSkill: ActionKind | null;
  opponentCount: number;
  preHire: boolean;
  hire: RosterHireModel | null;
}

function detailModelFrom(arena: GuildProgress, input: RosterDetailInput): RosterDetailModel {
  const { member, rank, level, growth, opponentCount } = input;
  const skills = skillActions(memberActions(guildParts(arena), member, rank)).map(action => ({
    action,
    name: t(`action.${action}`),
    effect: describeAction(action, opponentCount || undefined),
  }));
  const chosen = skills.find(skill => skill.action === input.selectedSkill) ?? null;
  const found = activeInheritanceOf(arena, member.id);
  const future: RosterFutureSkillModel[] = [];
  const ranks = [...new Set((member.mastery ?? []).map(step => step.rank).filter(at => at > rank))].sort(
    (a, b) => a - b,
  );
  for (const rankAt of ranks) {
    const conquests = conquestsUntilRank(arena.conquered.length, rankAt);
    const count = newMasteryActions(member, rankAt - 1, rankAt).length;
    for (let index = 0; index < count; index++) future.push({ rank: rankAt, conquests });
  }
  return {
    id: member.id,
    name: memberNameText(member),
    face: member.face,
    faceColor: member.faceColor,
    classKind: member.classKind,
    level,
    cap: input.cap,
    personalCap: input.personalCap,
    atPersonalCap: input.atPersonalCap,
    growth,
    growthName: t(`growth.${growth}`),
    aptitude: aptitudeMarkModels(member.aptitude),
    personalCapBelowGuild: input.personalCap < input.guildCap,
    expInto: input.expInto,
    expNeed: input.expNeed,
    expAtCap: input.expAtCap,
    expRatio: input.expRatio,
    stats: memberStatRowsFor(
      member.classKind,
      level,
      rank,
      growth,
      member.aptitude ?? zeroAptitude(),
      input.equipmentBonus ?? undefined,
      member.inheritance?.ability,
    ),
    equipment: input.equipment,
    equipmentReason: input.equipmentReason,
    skills,
    selected: chosen?.action ?? null,
    effect: chosen?.effect ?? null,
    conditions: memberConditionKinds(member).map(condition => ({
      kind: condition,
      name: t(`condition.${condition}`),
      hint: describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
    })),
    inheritance: {
      progress: found ? inheritanceProgressText(found.active) : null,
      what: found ? inheritanceWhatLabel(arena, found) : null,
      received: receivedInheritanceRows(member),
    },
    future,
    preHire: input.preHire,
    hire: input.hire,
  };
}
