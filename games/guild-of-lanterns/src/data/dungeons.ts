// The dungeons: an ordered list of floors, each one encounter. Everything here is provisional (仮): the deeper
// floors use the harder combinations, so a party that carries its wounds has to decide when to turn back.
import type { DungeonDef, DungeonId } from './types.ts';

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  // The first dungeon: five floors, from the open sky to the forest lord's hall at the end. The last floor is not
  // followed by a retreat check, so a party that keeps enough HP can clear the dungeon.
  forest: {
    name: 'forest',
    level: 5, // provisional (仮)
    floorLevels: [3, 3, 4, 5, 6], // provisional (仮)
    openLeague: 'novice',
    floors: ['sky', 'gale', 'gale', 'guard', 'lord'],
  },
  // The cave and its lake: six floors from the horde's and the crypt's enemies, light at the top and heavy at the
  // bottom.
  cave: {
    name: 'cave',
    level: 10, // provisional (仮)
    floorLevels: [8, 8, 9, 10, 10, 11], // provisional (仮)
    openLeague: 'horde',
    floors: ['sky', 'sky', 'gale', 'ambush', 'crypt', 'mixed'],
  },
  // The catacomb under the crypt: seven floors from the crypt's and the deep's enemies, light at the top and ending at
  // the crypt.
  catacomb: {
    name: 'catacomb',
    level: 15, // provisional (仮)
    floorLevels: [13, 13, 14, 14, 15, 15, 16], // provisional (仮)
    openLeague: 'crypt',
    floors: ['sky', 'gale', 'sky', 'gale', 'sky', 'sky', 'crypt'],
  },
};

export const DUNGEON_IDS: readonly DungeonId[] = ['forest', 'cave', 'catacomb'];
