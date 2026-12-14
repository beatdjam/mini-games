// The members a wipe leaves behind: where they fell, the wait before they are lost, the rescue and the revive. It reads
// the tables and never draws.
import { LEAGUE_RESCUE_TUNE, WIPE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import type { DungeonId } from '../../data/types.ts';
import type { LeagueRescue, RescueOutcome } from '../dive.ts';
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

// Bring home the members a rescue reached. Each one comes home safe or downed by its own draw: the longer it waited,
// the smaller its chance to come home safe. A downed member waits out its rest or a paid revive. The guild's rescue
// seed moves on, so the next rescue draws its own outcomes.
export function bringHomeMembers(
  progress: GuildProgress,
  members: readonly { id: string; left: number }[],
): RescueOutcome {
  const rescued: string[] = [];
  const safe: string[] = [];
  const downed: string[] = [];
  const seed = progress.rescueSeed;
  members.forEach((member, at) => {
    rescued.push(member.id);
    const waited = Math.max(0, WIPE_TUNE.lostAfter - member.left);
    const chance = Math.max(0, WIPE_TUNE.safeAtOnce - WIPE_TUNE.safeDropPerWait * waited);
    if (mix(seed, at) / 0x100000000 < chance) {
      safe.push(member.id);
      return;
    }
    downed.push(member.id);
    if (progress.roster.includes(member.id) && !progress.downed.includes(member.id)) {
      progress.downed.push(member.id);
      progress.downedRest[member.id] = WIPE_TUNE.restAfter;
    }
  });
  if (members.length > 0) progress.rescueSeed = (seed + 1) >>> 0;
  return { rescued, safe, downed };
}

// Bring home every member stranded in this dungeon at or above the floor a party has cleared. A rescued member leaves
// the arena party.
export function rescueStranded(progress: GuildProgress, dungeon: DungeonId, floor: number): RescueOutcome {
  const reached: { id: string; left: number }[] = [];
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.dungeon !== dungeon || entry.floor > floor) continue;
    delete progress.stranded[id];
    reached.push({ id, left: entry.left });
  }
  const outcome = bringHomeMembers(progress, reached);
  if (outcome.rescued.length > 0) normalizeFormation(progress);
  return outcome;
}

// The league's rescue: a guild with nobody left to send sends no rescue of its own, so every stranded member comes home
// revived and the league charges for each of them at the level of the dungeon it waits in. The guild pays even when it
// cannot, so the charge may leave it in debt.
export function leagueRescue(progress: GuildProgress): LeagueRescue | null {
  const entries = Object.entries(progress.stranded);
  if (entries.length === 0) return null;
  // A party still below may reach the stranded floor, so the league waits until the last party is home.
  if (progress.dives.length > 0) return null;
  if (readyMemberIds(progress).length > 0) return null;
  let cost = 0;
  const reached: { id: string; left: number }[] = [];
  for (const [id, entry] of entries) {
    cost += LEAGUE_RESCUE_TUNE.moneyPerMemberLevel * DUNGEONS[entry.dungeon].level;
    delete progress.stranded[id];
    reached.push({ id, left: entry.left });
  }
  // The league's healers treat everyone, so nobody comes home downed and the guild is never left with no one to send.
  const ids = reached.map(entry => entry.id);
  for (const id of ids) delete progress.downedRest[id];
  progress.downed = progress.downed.filter(other => !ids.includes(other));
  const outcome: RescueOutcome = { rescued: ids, safe: [...ids], downed: [] };
  progress.money -= cost;
  normalizeFormation(progress);
  return { members: entries.length, cost, debt: Math.max(0, -progress.money), ...outcome };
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

// One other dive or match has ended: every downed member has one less rest and a member with none left comes back. The
// members a rescue brought home during the dive that is ending are left out, so their rest starts after it.
export function endDownedWait(progress: GuildProgress, skip: ReadonlySet<string> = new Set()): void {
  for (const id of [...progress.downed]) {
    if (skip.has(id)) continue;
    const left = progress.downedRest[id] ?? WIPE_TUNE.restAfter;
    if (left > 1) {
      progress.downedRest[id] = left - 1;
      continue;
    }
    progress.downed = progress.downed.filter(other => other !== id);
    delete progress.downedRest[id];
  }
}

// Pay the guild's materials to bring a rescued member back. A member that is not waiting, or a guild that cannot pay,
// is refused.
export function reviveMember(progress: GuildProgress, id: string): boolean {
  const at = progress.downed.indexOf(id);
  if (at < 0) return false;
  if (progress.materials < WIPE_TUNE.reviveMaterials) return false;
  progress.materials -= WIPE_TUNE.reviveMaterials;
  progress.downed.splice(at, 1);
  delete progress.downedRest[id];
  return true;
}

// A small integer hash: the same seed and place give the same rescue outcome on every machine.
function mix(seed: number, at: number): number {
  let value = (seed ^ Math.imul(at + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}
