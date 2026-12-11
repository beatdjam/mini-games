// The dungeons: an ordered list of floors, each one encounter. Everything here is provisional (仮): the deeper
// floors use the harder combinations, so a party that carries its wounds has to decide when to turn back.
import type { DungeonDef, DungeonId } from './types.ts';

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  // The first dungeon: five floors, from the open sky to the large body at the end. The last floor is not followed by
  // a retreat check, so a party that keeps enough HP can clear the dungeon.
  forest: {
    name: 'forest',
    level: 5, // provisional (仮)
    openLeague: 'novice',
    floors: ['sky', 'gale', 'gale', 'guard', 'brute'],
  },
};

export const DUNGEON_IDS: readonly DungeonId[] = ['forest'];
