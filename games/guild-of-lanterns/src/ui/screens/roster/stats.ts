// A member's numbers: the values at its level, rank and growth, and the rows the detail panel lists them in.
import { t } from '@engine/core/index.ts';
import type { EquipmentBonus } from '../../../data/equipment.ts';
import { zeroAptitude, type GrowthKind, type MemberAptitude } from '../../../data/growth.ts';
import type { GuildMember } from '../../../data/roster.ts';
import {
  memberEquipmentBonus,
  memberGrowth,
  memberLevel,
  memberRank,
  type GuildProgress,
} from '../../../logic/arena.ts';
import { memberStats } from '../../../logic/memberStats.ts';

export interface RosterStatModel {
  key: string;
  label: string;
  value: number;
  before: number | null; // the value without equipment when the equipped items change it
  hint: string;
}

// The panel's numbers with their names and one-line hints, in the order the table draws them.
export function memberStatRowsFor(
  classKind: GuildMember['classKind'],
  level: number,
  rank: number,
  growth: GrowthKind,
  aptitude: Partial<MemberAptitude>,
  equipmentBonus?: EquipmentBonus,
  inheritance?: Partial<MemberAptitude>,
): RosterStatModel[] {
  const base = statValuesFor(classKind, level, rank, growth, aptitude, undefined, inheritance);
  const values = equipmentBonus
    ? statValuesFor(classKind, level, rank, growth, aptitude, equipmentBonus, inheritance)
    : base;
  const changed = (before: number, after: number): number | null => (before === after ? null : before);
  const rows: RosterStatModel[] = [
    {
      key: 'hp',
      label: t('guild.stat.hp'),
      value: values.hp,
      before: changed(base.hp, values.hp),
      hint: t('guild.statHint.hp'),
    },
    {
      key: 'atk',
      label: t('guild.stat.atk'),
      value: values.atk,
      before: changed(base.atk, values.atk),
      hint: t('guild.statHint.atk'),
    },
    {
      key: 'def',
      label: t('guild.stat.def'),
      value: values.def,
      before: changed(base.def, values.def),
      hint: t('guild.statHint.def'),
    },
    {
      key: 'speed',
      label: t('guild.stat.speed'),
      value: values.speed,
      before: changed(base.speed, values.speed),
      hint: t('guild.statHint.speed'),
    },
  ];
  if (values.mp > 0)
    rows.push({
      key: 'mp',
      label: t('guild.stat.mp'),
      value: values.mp,
      before: null,
      hint: t('guild.statHint.mp'),
    });
  else
    rows.push({
      key: 'spirit',
      label: t('guild.stat.spirit'),
      value: values.spirit,
      before: null,
      hint: t('guild.statHint.spirit'),
    });
  return rows;
}

function statValuesFor(
  classKind: GuildMember['classKind'],
  level: number,
  rank: number,
  growth: GrowthKind,
  aptitude: Partial<MemberAptitude>,
  equipment?: Partial<EquipmentBonus>,
  inheritance?: Partial<MemberAptitude>,
): {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
} {
  const stats = memberStats(classKind, level, rank, undefined, growth, equipment, aptitude, inheritance);
  return {
    hp: Math.round(stats.maxHp),
    atk: Math.round(stats.atk),
    def: Math.round(stats.def),
    speed: Math.round(stats.speed),
    mp: stats.maxMp,
    spirit: stats.maxSpirit,
  };
}

// A member's values with its class growth at the member's own level and pace and its own mastery gain, as a match sends
// them. The panel shows them as whole numbers; the battle keeps the raw attack and defence they round from.
export function memberStatValues(
  arena: GuildProgress,
  member: GuildMember,
): {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
} {
  return statValuesFor(
    member.classKind,
    memberLevel(arena, member.id),
    memberRank(arena, member.id),
    memberGrowth(arena, member.id),
    member.aptitude ?? zeroAptitude(),
    memberEquipmentBonus(arena, member.id),
    member.inheritance?.ability,
  );
}
