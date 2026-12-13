// The members a wipe leaves behind: where they fell, the wait before they are lost, the rescue and the revive. It reads
// the tables and never draws.
import { WIPE_TUNE } from '../../data/dive.ts';
import { INITIAL_MEMBERS } from '../../data/roster.ts';
import type { DungeonId } from '../../data/types.ts';
import { normalizeFormation } from './party.ts';
import { normalizeGuildRules, readyMemberIds, type GuildProgress } from './progress.ts';
import { partySeats } from './rewards.ts';

// Leave a wiped party on the floor it fell on. The wipe itself does not shorten anyone's wait. When no other member
// would stay ready to rescue the party, the party comes home instead. A stranded member leaves the arena party.
export function strandParty(
  progress: GuildProgress,
  dungeon: DungeonId,
  floor: number,
  memberIds: readonly string[],
): boolean {
  const leaving = new Set(memberIds);
  const others = readyMemberIds(progress).filter(id => !leaving.has(id));
  if (others.length === 0) return false;
  for (const id of memberIds) {
    if (!progress.roster.includes(id)) continue;
    progress.stranded[id] = { dungeon, floor, left: WIPE_TUNE.lostAfter };
  }
  normalizeFormation(progress);
  return true;
}

// Bring home every member stranded in this dungeon at or above the floor a party has cleared. They come home downed
// and wait for a revive. A rescued member leaves the arena party.
export function rescueStranded(progress: GuildProgress, dungeon: DungeonId, floor: number): string[] {
  const rescued: string[] = [];
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.dungeon !== dungeon || entry.floor > floor) continue;
    delete progress.stranded[id];
    if (progress.roster.includes(id) && !progress.downed.includes(id)) progress.downed.push(id);
    rescued.push(id);
  }
  if (rescued.length > 0) normalizeFormation(progress);
  return rescued;
}

// One other dive or match has ended: every stranded member has one less to wait. A member whose wait runs out is lost.
// The first members never leave the guild, so their wait stops at one.
export function endStrandedWait(progress: GuildProgress): void {
  let lost = false;
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.left > 1) {
      entry.left -= 1;
      continue;
    }
    if (INITIAL_MEMBERS.includes(id)) continue;
    loseMember(progress, id);
    lost = true;
  }
  if (!lost) return;
  if (progress.party.length === 0) progress.party = progress.roster.slice(0, partySeats(progress.cleared));
  normalizeFormation(progress);
  normalizeGuildRules(progress);
}

// Pay the guild's materials to bring a rescued member back. A member that is not waiting, or a guild that cannot pay,
// is refused.
export function reviveMember(progress: GuildProgress, id: string): boolean {
  const at = progress.downed.indexOf(id);
  if (at < 0) return false;
  if (progress.materials < WIPE_TUNE.reviveMaterials) return false;
  progress.materials -= WIPE_TUNE.reviveMaterials;
  progress.downed.splice(at, 1);
  return true;
}

// A lost member leaves the guild and everything the guild kept for it.
function loseMember(progress: GuildProgress, id: string): void {
  delete progress.stranded[id];
  progress.roster = progress.roster.filter(other => other !== id);
  progress.party = progress.party.filter(other => other !== id);
  delete progress.seats[id];
  delete progress.rules[id];
  delete progress.memberExp[id];
}
