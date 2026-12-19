// The inheritance's shared words: how far a teacher has come with its apprentice, what is being handed over, and the
// list of inheritances a member already received with the teacher's name. It reads the guild and makes text only.
import { t } from '@engine/core/index.ts';
import { INHERITANCE_TUNE, type InheritanceKind, type MemberInheritance } from '../data/guild.ts';
import type { MemberAptitude } from '../data/growth.ts';
import type { GuildMember } from '../data/roster.ts';
import type { ActiveInheritance, GuildProgress } from '../logic/arena.ts';
import { inheritanceAbilityPct } from '../logic/arena.ts';

export interface MemberInheritanceActive {
  teacherId: string;
  active: ActiveInheritance;
}

export interface ReceivedInheritanceRow {
  kind: InheritanceKind;
  stat: string | null;
  what: string;
  from: string;
  line: string;
}

// The percentage as the screen shows it: whole numbers when they fall whole, one decimal otherwise.
export function inheritancePctText(pct: number): string {
  return String(Math.round(pct * 10) / 10);
}

// The ability inheritance's percentages on the four stats it touches, in the table's order.
export function inheritanceAbilityValue(pct: number): string {
  const sep = t('guild.inheritance.sep');
  return INHERITANCE_TUNE.ability.stats
    .map(stat =>
      t('guild.inheritance.abilityPart', {
        stat: t(`guild.stat.${stat}`),
        pct: inheritancePctText(pct),
      }),
    )
    .join(sep);
}

// What one inheritance hands over, without the kind's short label: the ability's stats, the skill's name or the
// condition's name.
export function inheritanceValue(
  progress: GuildProgress,
  teacherId: string,
  kind: InheritanceKind,
  pick?: string,
): string {
  const teacher = progress.members[teacherId];
  if (kind === 'ability') return inheritanceAbilityValue(inheritanceAbilityPct(progress, teacherId));
  if (kind === 'skill') return pick ? t(`action.${pick}`) : '';
  return teacher ? t(`condition.${teacher.condition}`) : '';
}

// The short label of what is being handed over: the kind and its value.
export function inheritanceWhatText(
  progress: GuildProgress,
  teacherId: string,
  kind: InheritanceKind,
  pick?: string,
): string {
  return t('guild.inheritance.whatValue', {
    kind: t(`guild.inheritance.kind.${kind}`),
    value: inheritanceValue(progress, teacherId, kind, pick),
  });
}

// The inheritance a teacher is passing now, or the one its apprentice is receiving now.
export function activeInheritanceOf(progress: GuildProgress, memberId: string): MemberInheritanceActive | null {
  const direct = progress.inheritances[memberId];
  if (progress.teachers.includes(memberId) && direct) return { teacherId: memberId, active: direct };
  for (const [teacherId, apprenticeId] of Object.entries(progress.apprentices)) {
    if (apprenticeId !== memberId) continue;
    const active = progress.inheritances[teacherId];
    if (active) return { teacherId, active };
  }
  return null;
}

// The stage line: the stages reached out of all of them and the finished dives or matches left until the inheritance
// is handed over.
export function inheritanceProgressText(active: ActiveInheritance): string {
  const left = (INHERITANCE_TUNE.stages - active.stage) * INHERITANCE_TUNE.roundsPerStage - active.rounds;
  return t('guild.inheritance.progress', {
    stage: active.stage,
    stages: INHERITANCE_TUNE.stages,
    left,
  });
}

// The line under a place or a card: how far the inheritance has come and what will be handed over.
export function inheritanceWhatLabel(progress: GuildProgress, found: MemberInheritanceActive): string {
  return t('guild.inheritance.whatLabel', {
    what: inheritanceWhatText(progress, found.teacherId, found.active.kind, found.active.pick),
  });
}

export function inheritanceActiveLineText(progress: GuildProgress, found: MemberInheritanceActive): string {
  return t('guild.inheritance.activeLine', {
    progress: inheritanceProgressText(found.active),
    whatLabel: inheritanceWhatLabel(progress, found),
  });
}

function sourceName(member: GuildMember, kind: InheritanceKind): string {
  const key = member.inheritance?.from?.[kind];
  return key ? t(key) : t('guild.detail.inheritanceUnknownName');
}

// The inheritances a member received, one row per ability stat and one row for a skill or a condition, each naming
// the teacher it came from.
export function receivedInheritanceRows(member: GuildMember): ReceivedInheritanceRow[] {
  const inheritance: MemberInheritance | undefined = member.inheritance;
  if (!inheritance) return [];
  const rows: ReceivedInheritanceRow[] = [];
  const ability: Partial<MemberAptitude> | undefined = inheritance.ability;
  if (ability) {
    for (const stat of INHERITANCE_TUNE.ability.stats) {
      const pct = ability[stat] ?? 0;
      if (pct === 0) continue;
      const what = t('guild.inheritance.abilityPart', { stat: t(`guild.stat.${stat}`), pct: inheritancePctText(pct) });
      const from = sourceName(member, 'ability');
      rows.push({ kind: 'ability', stat, what, from, line: t('guild.detail.inheritanceLine', { name: from, what }) });
    }
  }
  if (inheritance.skill) {
    const what = t('guild.inheritance.skillValue', { skill: t(`action.${inheritance.skill}`) });
    const from = sourceName(member, 'skill');
    rows.push({ kind: 'skill', stat: null, what, from, line: t('guild.detail.inheritanceLine', { name: from, what }) });
  }
  if (inheritance.condition) {
    const what = t('guild.inheritance.conditionValue', { condition: t(`condition.${inheritance.condition}`) });
    const from = sourceName(member, 'condition');
    rows.push({
      kind: 'condition',
      stat: null,
      what,
      from,
      line: t('guild.detail.inheritanceLine', { name: from, what }),
    });
  }
  return rows;
}
