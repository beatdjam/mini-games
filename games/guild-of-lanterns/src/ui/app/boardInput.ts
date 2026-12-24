// What the build screen's board shows: the allies in their seats, the opponents, and the member and rule its marks follow.
// This file only reads the state.
import { t } from '@engine/core/index.ts';
import { seatRow } from '../../data/roster.ts';
import type { Seat } from '../../data/types.ts';
import {
  deployedMembers,
  divingMemberIds,
  memberRow,
  memberSeat,
  seatedMembers,
  type GuildProgress,
} from '../../logic/arena.ts';
import { allySeat, type BoardAllyInput, type BoardInput } from '../build/model.ts';
import { memberNameText } from '../members.ts';
import { memberElementChoices } from '../screens/roster.ts';
import { currentGuildDive } from './runtime.ts';
import { divePickSeats, enemyHelp, guildArena, reachAction, reachMemberIndex, reachWhen } from './state.ts';
import { isArenaMode, isDungeonMode, currentOpponents } from './mode.ts';
import { activeMember, activeParty, memberName } from './party.ts';

// The state the model takes: the party as the screen shows it, the opponents, and the member and rule the marks follow.
// The arena's board keeps a seated member who cannot go out in its seat with a mark; the move and the pick follow the
// members who can fight.
export function boardInput(): BoardInput {
  const dungeon = isDungeonMode();
  const diveSeats: Record<string, Seat> = dungeon ? { ...divePickSeats() } : {};
  if (dungeon) {
    for (const member of currentGuildDive()?.members ?? []) diveSeats[member.id] = member.seat;
  }
  if (isArenaMode()) {
    return {
      allies: arenaBoardAllies(),
      opponents: currentOpponents(),
      reachMemberIndex: reachMemberIndex(),
      reachAction: reachAction(),
      reachWhen: reachWhen(),
      selectedEnemySeat: enemyHelp()?.seat ?? null,
    };
  }
  return {
    allies: activeParty().map((slot, index) => {
      const member = activeMember(index);
      return {
        slot,
        member,
        seat: allySeat(slot, index, { arena: guildArena(), dungeon, diveSeats }),
        reachRow: member ? memberRow(guildArena(), member.id) : slot.row,
        name: memberName(index),
        elements: member ? memberElementChoices(member) : [],
        battleIndex: index,
        unavailable: null,
      };
    }),
    opponents: currentOpponents(),
    reachMemberIndex: reachMemberIndex(),
    reachAction: reachAction(),
    reachWhen: reachWhen(),
    selectedEnemySeat: enemyHelp()?.seat ?? null,
  };
}

// The arena's seats as the board shows them: every seated member in its seat, with the ones who cannot fight marked.
function arenaBoardAllies(): BoardAllyInput[] {
  const arena = guildArena();
  const battleIndexes = new Map(deployedMembers(arena).map((member, index) => [member.id, index]));
  return seatedMembers(arena).map(member => {
    const seat = memberSeat(arena, member.id);
    return {
      slot: { classKind: member.classKind, row: seatRow(seat), seat },
      member,
      seat,
      reachRow: seatRow(seat),
      name: memberNameText(member),
      elements: memberElementChoices(member),
      battleIndex: battleIndexes.get(member.id) ?? null,
      unavailable: memberUnavailableMark(arena, member.id),
    };
  });
}

// The mark a seated member carries when it cannot go out: downed, stranded or away on a dive.
function memberUnavailableMark(arena: GuildProgress, id: string): string | null {
  if (arena.downed.includes(id)) return t('guild.downed');
  if (arena.stranded[id]) return t('guild.strandedShort');
  if (divingMemberIds(arena).includes(id)) return t('guild.diving');
  return null;
}
