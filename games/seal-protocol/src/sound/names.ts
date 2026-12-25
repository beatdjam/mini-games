// Every sound of the game in one table.
import { ANOMALY_SOUNDS } from './recipes/anomalies.ts';
import { FOE_SOUNDS } from './recipes/foes.ts';
import { MUSIC_SOUNDS } from './recipes/music.ts';
import { PLAYER } from './recipes/player.ts';
import { RITE_SOUNDS } from './recipes/rites.ts';
import { ROOM_SOUNDS } from './recipes/room.ts';
import { SCREEN_SOUNDS } from './recipes/screen.ts';
import type { Recipe } from './bank.ts';

const ALL = {
  ...PLAYER,
  ...FOE_SOUNDS,
  ...ANOMALY_SOUNDS,
  ...RITE_SOUNDS,
  ...SCREEN_SOUNDS,
  ...ROOM_SOUNDS,
  ...MUSIC_SOUNDS,
};
export type SoundName = keyof typeof ALL;
export const SOUNDS: Record<SoundName, Recipe> = ALL;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[]; // the keys of the table above
