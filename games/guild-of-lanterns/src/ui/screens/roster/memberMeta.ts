// The one line that names a member's class, row, temperament and rule slots, and the elements it may cast.
import { t } from '@engine/core/index.ts';
import { memberElements, type GuildMember } from '../../../data/roster.ts';
import type { Element, Row } from '../../../data/types.ts';
import { guildParts, memberRank, memberSlotsFor, type GuildProgress } from '../../../logic/arena.ts';

export function memberMeta(
  arena: GuildProgress,
  member: GuildMember,
  row: Row = member.row,
  withTemperament = true,
): string {
  const rank = memberRank(arena, member.id);
  const parts = [
    t(`class.${member.classKind}`),
    t(`row.${row}`),
    t('guild.slotCount', { n: memberSlotsFor(guildParts(arena), member, rank) }),
  ];
  if (withTemperament) parts.splice(2, 0, t(`temperament.${member.temperament}`));
  return parts.join(t('guild.metaSep'));
}

// The attributes a member may cast: only a mage names them.
export function memberElementChoices(member: GuildMember): readonly Element[] {
  return member.classKind === 'mage' ? memberElements(member) : [];
}
