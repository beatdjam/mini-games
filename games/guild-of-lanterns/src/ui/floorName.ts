// The shared words for a dungeon and a floor: the dungeon's name, a space, then the floor's number with 階. Every
// screen that names a floor in a dungeon builds it here, so the words stay the same wherever the floor is shown.
import { t } from '@engine/core/index.ts';
import type { DungeonId } from '../data/types.ts';

export function dungeonFloorText(dungeon: DungeonId, floor: number): string {
  return t('dungeon.floorLabel', { dungeon: t(`dungeon.${dungeon}`), floor });
}
