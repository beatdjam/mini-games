// The result's sounds: the jingle over the screen's song, the song held down while the frame covers the stage, and the
// effects of a draw, a dive's end and the rewards.
import { musicVolume, sfx } from '@engine/audio/index.ts';
import { MUSIC_TUNE, type JingleKind } from '../../data/music.ts';
import { SFX_GAP, SFX_TUNE } from '../../data/sfx.ts';
import type { BattleOutcome } from '../../logic/battle.ts';
import type { DiveEnd } from '../../logic/dive.ts';
import type { ArenaResultSound } from './battleModel.ts';

// The result frame's music: a jingle plays over the screen's song, and the frame ducks the song while it covers the
// stage. The page keeps the jingle's timer, so it says here whether a jingle already holds the music down.
interface ResultAudio {
  jinglePlaying(): boolean;
  playJingle(kind: JingleKind): void;
}

let resultAudio: ResultAudio = { jinglePlaying: () => false, playJingle: () => {} };

export function setResultAudio(audio: ResultAudio): void {
  resultAudio = audio;
}

// The frame ducks the screen's song while it covers the stage, unless a jingle is already playing (its timer restores
// the volume when it ends).
export function duckResultMusic(open: boolean): void {
  if (resultAudio.jinglePlaying()) return;
  musicVolume(open ? MUSIC_TUNE.resultDuck : 1);
}

export function playOutcomeSound(jingle: JingleKind | null): void {
  if (jingle) resultAudio.playJingle(jingle);
  else duckResultMusic(true);
}

// The result's own sound: a win and a loss are the jingle's effect, and a time-up draw is the lower pair.
export function playResultSfx(outcome: BattleOutcome): void {
  if (outcome !== 'draw') return;
  sfx('gl.timeout', SFX_GAP['gl.timeout']);
}

export function playDiveEndSfx(end: DiveEnd): void {
  if (end === 'clear') return; // the victory jingle already plays
  const name = end === 'wipe' ? 'gl.wipe' : 'gl.diveReturn';
  sfx(name, SFX_GAP[name]);
}

// The conquest, the companion who joins, and the skill or slot the new rank opens, each a beat after the last.
export function playRewardSfx(sound: ArenaResultSound): void {
  let delay = SFX_TUNE.rewardDelayMs;
  if (sound.conquered) {
    // the conquest jingle already plays the fanfare; only the companions and the skills follow it
    if (!resultAudio.jinglePlaying()) window.setTimeout(() => sfx('gl.conquest', SFX_GAP['gl.conquest']), delay);
    delay += SFX_GAP['gl.conquest'];
  }
  if (sound.recruited > 0) {
    window.setTimeout(() => sfx('gl.recruit', SFX_GAP['gl.recruit']), delay);
    delay += SFX_GAP['gl.recruit'];
  }
  if (sound.unlocks > 0 || sound.rewards > 0) {
    window.setTimeout(() => sfx('gl.skillOpen', SFX_GAP['gl.skillOpen']), delay);
  }
}
