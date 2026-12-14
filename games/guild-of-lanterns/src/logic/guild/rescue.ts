// The rescue requests the desk takes: the groups of stranded members, what it costs to bring each group home, and the
// request that pays. It reads the tables and never draws.
import { RESCUE_TUNE } from '../../data/guild.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import type { DungeonId } from '../../data/types.ts';
import type { RescueOutcome } from '../dive.ts';
import { normalizeFormation } from './party.ts';
import type { GuildProgress } from './progress.ts';
import { bringHomeMembers } from './stranded.ts';

// One group the desk can bring home: the members stranded on one floor of one dungeon and the price for the group.
export interface RescueRequest {
  dungeon: DungeonId;
  floor: number; // the floor the party fell on
  members: string[]; // the stranded members on that floor
  cost: number; // money the request asks
}

// The groups waiting at the desk, one for each floor of each dungeon. The price rises with the dungeon's level, the
// floor and the members, and paying it is dearer than going to the dungeon yourself.
export function rescueRequests(progress: GuildProgress): RescueRequest[] {
  const groups = new Map<string, RescueRequest>();
  for (const [id, entry] of Object.entries(progress.stranded)) {
    const key = `${entry.dungeon}:${entry.floor}`;
    const group = groups.get(key);
    if (group) {
      group.members.push(id);
      continue;
    }
    groups.set(key, { dungeon: entry.dungeon, floor: entry.floor, members: [id], cost: 0 });
  }
  const requests = [...groups.values()];
  for (const request of requests) request.cost = rescueCost(request.dungeon, request.floor, request.members.length);
  return requests;
}

// What a rescue request costs for a party that fell on this floor of this dungeon.
export function rescueCost(dungeon: DungeonId, floor: number, members: number): number {
  return Math.round(
    RESCUE_TUNE.base +
      RESCUE_TUNE.perDungeonLevel * DUNGEONS[dungeon].level +
      RESCUE_TUNE.perFloor * Math.max(1, floor) +
      RESCUE_TUNE.perMember * Math.max(1, members),
  );
}

// Pay the desk to bring one group home. They come home safe or downed, like a party rescued in the dungeon. A group
// that is not waiting, or a guild that cannot pay, is refused and the money is kept.
export function requestRescue(progress: GuildProgress, dungeon: DungeonId, floor: number): RescueOutcome {
  const request = rescueRequests(progress).find(item => item.dungeon === dungeon && item.floor === floor);
  if (!request || progress.money < request.cost) return { rescued: [], safe: [], downed: [] };
  progress.money -= request.cost;
  const reached: { id: string; left: number }[] = [];
  for (const id of request.members) {
    const entry = progress.stranded[id];
    if (!entry) continue;
    delete progress.stranded[id];
    reached.push({ id, left: entry.left });
  }
  const outcome = bringHomeMembers(progress, reached);
  normalizeFormation(progress);
  return outcome;
}
