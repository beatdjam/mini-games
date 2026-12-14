// The members a wipe leaves behind: where they fell, the wait before they are lost, the rescue and the revive. It reads
// the tables and never draws.
import { LEAGUE_RESCUE_TUNE, WIPE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import type { DungeonId } from '../../data/types.ts';
import type { LeagueRescue } from '../dive.ts';
import { normalizeFormation } from './party.ts';
import { normalizeGuildRules, readyMemberIds, type GuildProgress } from './progress.ts';
import { partySeats } from './rewards.ts';
import { removeMember } from './roster.ts';

// Leave a wiped party on the floor it fell on. The wipe itself does not shorten anyone's wait. A stranded member leaves
// the arena party.
export function strandParty(
  progress: GuildProgress,
  dungeon: DungeonId,
  floor: number,
  memberIds: readonly string[],
): void {
  for (const id of memberIds) {
    if (!progress.roster.includes(id)) continue;
    progress.stranded[id] = { dungeon, floor, left: WIPE_TUNE.lostAfter };
  }
  normalizeFormation(progress);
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

// The league's rescue: a guild with nobody left to send sends no rescue of its own, so every stranded member comes home
// downed and the league charges for each of them at the level of the dungeon it waits in. The guild pays even when it
// cannot, so the charge may leave it in debt.
export function leagueRescue(progress: GuildProgress): LeagueRescue | null {
  const entries = Object.entries(progress.stranded);
  if (entries.length === 0) return null;
  // A party still below may reach the stranded floor, so the league waits until the last party is home.
  if (progress.dives.length > 0) return null;
  if (readyMemberIds(progress).length > 0) return null;
  let cost = 0;
  for (const [id, entry] of entries) {
    cost += LEAGUE_RESCUE_TUNE.moneyPerMemberLevel * DUNGEONS[entry.dungeon].level;
    delete progress.stranded[id];
    if (progress.roster.includes(id) && !progress.downed.includes(id)) progress.downed.push(id);
  }
  progress.money -= cost;
  normalizeFormation(progress);
  return { members: entries.length, cost, debt: Math.max(0, -progress.money) };
}

// One other dive or match has ended: every stranded member has one less to wait. A member whose wait runs out is lost.
export function endStrandedWait(progress: GuildProgress): void {
  let lost = false;
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.left > 1) {
      entry.left -= 1;
      continue;
    }
    removeMember(progress, id);
    lost = true;
  }
  if (!lost) return;
  if (progress.arenaParty.members.length === 0) {
    progress.arenaParty.members = progress.roster.slice(0, partySeats(progress.cleared));
  }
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
