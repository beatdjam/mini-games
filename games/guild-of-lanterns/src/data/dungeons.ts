// The dungeons: an ordered list of floors, each one encounter. Everything here is provisional (仮): the deeper
// floors use the harder combinations, so a party that carries its wounds has to decide when to turn back.
import type { DungeonDef, DungeonId } from './types.ts';

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  // The first dungeon: ten floors, from plain soldiers to the large bodies.
  forest: {
    name: 'forest',
    floors: ['field', 'pack', 'sky', 'guard', 'mixed', 'brute', 'mixed', 'brute', 'mixed', 'brute'],
  },
};

export const DUNGEON_IDS: readonly DungeonId[] = ['forest'];
