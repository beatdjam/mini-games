// The roster's size, the scouts the desk hires, and the members who leave it: a dismissal, a retirement or a loss. It
// reads the tables and never draws.
import { FACILITY_TUNE, GUILD_TUNE } from '../../data/guild.ts';
import { GROWTH_TUNE } from '../../data/growth.ts';
import { experienceForLevel } from '../growth.ts';
import { normalizeFormation, normalizeMemberRules } from './party.ts';
import {
  divingMemberIds,
  guildParts,
  memberDef,
  memberLevel,
  memberPersonalCapOf,
  memberRank,
  type GuildProgress,
} from './progress.ts';
import { scoutCandidates, scoutMember } from './scout.ts';
import { takenFor } from './memberPool.ts';

// The members the roster may hold. The barracks opens two more with each stage; the conquest's recruit may still push
// past it.
export function rosterCap(progress: GuildProgress): number {
  return GUILD_TUNE.rosterCap + progress.barracksStage * FACILITY_TUNE.barracks.placesPerStage;
}

// Whether the roster is full.
export function rosterFull(progress: GuildProgress): boolean {
  return progress.roster.length >= rosterCap(progress);
}

// Replace the desk's candidates. A new seed builds the next three; the guild cap rising and a dive coming home call it.
export function refreshScoutCandidates(progress: GuildProgress): void {
  progress.scoutSeed = (progress.scoutSeed + 1) >>> 0;
  progress.scouts = scoutCandidates(progress.scoutSeed, progress.conquered.length, takenFor(progress.members));
}

// Hire a candidate: the guild pays its price and the scout joins the roster at the level it came with. A full roster or
// a guild that cannot pay is refused. The scout keeps a plain attack built from its class's conditions.
export function hireScout(progress: GuildProgress, id: string): boolean {
  const at = progress.scouts.findIndex(candidate => candidate.id === id);
  if (at < 0) return false;
  if (rosterFull(progress)) return false;
  if (progress.roster.includes(id)) return false;
  const candidate = progress.scouts[at]!;
  if (progress.money < candidate.price) return false;
  const member = scoutMember(candidate);
  progress.money -= candidate.price;
  progress.scouts.splice(at, 1);
  progress.members[member.id] = member;
  progress.roster.push(member.id);
  progress.memberExp[member.id] = experienceForLevel(candidate.level);
  progress.fallbacks[member.id] = 'attack';
  progress.rules[member.id] = normalizeMemberRules([], guildParts(progress), member, memberRank(progress, member.id));
  return true;
}

// Whether the guild would have nobody to send without this member: no dive is out to come home, and everyone else is
// stranded, downed or retired. Waits only pass when a dive or a match ends, so such a guild could never move again. A
// teacher or an apprentice may leave the training hall, so it counts as someone to send.
export function lastToSend(progress: GuildProgress, id: string): boolean {
  if (progress.dives.length > 0) return false;
  const sendable = progress.roster.filter(
    other => !progress.stranded[other] && !progress.downed.includes(other) && !progress.retired.includes(other),
  );
  return sendable.length === 1 && sendable[0] === id;
}

// Dismiss a member. A dismissed member never comes back. The last member, a member out on a dive, a stranded member,
// the last one the guild can send, and a dismissal that would leave no one deployed are refused.
export function dismissMember(progress: GuildProgress, id: string): boolean {
  if (!progress.roster.includes(id)) return false;
  if (progress.roster.length <= 1) return false;
  if (divingMemberIds(progress).includes(id)) return false;
  if (progress.stranded[id]) return false;
  if (lastToSend(progress, id)) return false;
  if (progress.arenaParty.members.includes(id) && progress.arenaParty.members.length <= 1) return false;
  removeMember(progress, id);
  normalizeFormation(progress);
  return true;
}

// Whether the member has reached its own growth cap, the one condition a retirement asks. A cap past the deepest level
// the game can show counts as that deepest level.
export function memberAtPersonalCap(progress: GuildProgress, id: string): boolean {
  if (!memberDef(progress, id)) return false;
  const cap = Math.min(memberPersonalCapOf(progress, id), GROWTH_TUNE.maxLevel);
  return memberLevel(progress, id) >= cap;
}

// Retire a member at its own growth cap. A retired member keeps its place in the roster but leaves the party, and it
// neither goes out nor dives again. A member out on a dive and the last one the guild can send are refused. A member
// that was apprenticed is let go first.
export function retireMember(progress: GuildProgress, id: string): boolean {
  if (!progress.roster.includes(id)) return false;
  if (progress.retired.includes(id)) return false;
  if (divingMemberIds(progress).includes(id)) return false;
  if (!memberAtPersonalCap(progress, id)) return false;
  if (lastToSend(progress, id)) return false;
  progress.retired.push(id);
  normalizeFormation(progress);
  for (const teacher of Object.keys(progress.apprentices)) {
    if (progress.apprentices[teacher] !== id) continue;
    delete progress.apprentices[teacher];
    delete progress.inheritances[teacher];
  }
  return true;
}

// A member leaves the guild for good. Its saved rules, seat, experience, equipment and definition go with it, and the
// save keeps its id so it is not brought back. Its equipped items return to the warehouse.
export function removeMember(progress: GuildProgress, id: string): void {
  const at = progress.roster.indexOf(id);
  if (at >= 0) progress.roster.splice(at, 1);
  progress.arenaParty.members = progress.arenaParty.members.filter(other => other !== id);
  delete progress.arenaParty.seats[id];
  for (const party of progress.diveParties) {
    party.members = party.members.filter(other => other !== id);
    delete party.seats[id];
  }
  delete progress.rules[id];
  delete progress.fallbacks[id];
  delete progress.memberExp[id];
  delete progress.members[id];
  const loadout = progress.equipment[id];
  if (loadout) {
    for (const itemId of Object.values(loadout)) if (itemId) progress.warehouse.push(itemId);
    delete progress.equipment[id];
  }
  delete progress.stranded[id];
  progress.downed = progress.downed.filter(other => other !== id);
  delete progress.downedRest[id];
  progress.retired = progress.retired.filter(other => other !== id);
  progress.teachers = progress.teachers.filter(other => other !== id);
  delete progress.apprentices[id];
  delete progress.inheritances[id];
  delete progress.inheritanceTaught[id];
  for (const teacher of Object.keys(progress.apprentices)) {
    if (progress.apprentices[teacher] !== id) continue;
    delete progress.apprentices[teacher];
    delete progress.inheritances[teacher];
  }
  if (!progress.departed.includes(id)) progress.departed.push(id);
}
