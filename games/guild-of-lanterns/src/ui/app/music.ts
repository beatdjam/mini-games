// The page's music: the song a screen plays, the jingles over it and a cleared floor's cues. The screen says which song
// it is on, so this file decides nothing about the page and only keeps the song and the jingle's timer.
import { musicVolume, setMusic, sfx } from '@engine/audio/index.ts';
import { JINGLES, type JingleKind } from '../../data/music.ts';
import { SFX_GAP, SFX_TUNE, playSfx } from '../../data/sfx.ts';
import type { DiveFloor } from '../../logic/dive.ts';
import { restoreResultMusic } from '../screens/result.ts';
import { fightSession } from './runtime.ts';

// The song the screen asks for: the recipe's name and whether it takes the boss arrangement.
export interface ScreenSong {
  name: string;
  boss: boolean;
}

let baseMusic: ScreenSong | null = null;
let jingleTimer: number | null = null;

function clearJingle(): void {
  if (jingleTimer === null) return;
  window.clearTimeout(jingleTimer);
  jingleTimer = null;
}

export function jinglePlaying(): boolean {
  return jingleTimer !== null;
}

// Move to the screen's song: a new scene or battle takes over from a jingle or a duck.
export function syncMusic(song: ScreenSong): void {
  clearJingle();
  baseMusic = song;
  musicVolume(1);
  setMusic(song.name, song.boss);
}

// A short jingle for a win, a loss, a conquest or the whole guild's clear: the recipe's effect over the screen's own
// song, kept down for the jingle's length and brought back after it.
export function playJingle(kind: JingleKind, song: ScreenSong): void {
  clearJingle();
  const jingle = JINGLES[kind];
  baseMusic = baseMusic ?? song;
  musicVolume(0);
  playSfx(jingle.sound, SFX_GAP[jingle.sound]);
  jingleTimer = window.setTimeout(() => {
    jingleTimer = null;
    restoreResultMusic();
  }, jingle.ms);
}

// A cleared floor, then the retreat row that held, a beat later so the two do not overlap.
export function playFloorSfx(record: DiveFloor): void {
  if (fightSession().speed === 'instant') return;
  if (record.outcome === 'win') sfx('gl.floorClear', SFX_GAP['gl.floorClear']);
  if (record.retreat && record.retreat.held !== null) {
    window.setTimeout(() => sfx('gl.retreat', SFX_GAP['gl.retreat']), SFX_TUNE.rewardDelayMs / 2);
  }
}
