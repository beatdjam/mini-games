// The sound of the game: `createSound()`. Silent until `start`, which a press must call. Every sound is made here, in
// code (recipes/); no audio files.
import type { Game } from '../logic/types.ts';
import type { SoundView } from '../view/contract.ts';
import { createAmbience } from './ambience.ts';
import { createBank } from './bank.ts';
import { createBody } from './body.ts';
import { createFoes } from './foes.ts';
import { createHauntSound } from './haunt.ts';
import { createMixer } from './mixer.ts';
import type { Mixer } from './mixer.ts';
import { SOUNDS } from './names.ts';
import type { SoundName } from './names.ts';
import { createDesk } from './part.ts';
import { createRites } from './rites.ts';
import { createScore } from './score.ts';
import type { SoundEvent } from './soon.ts';

// what the screens ask for: the rules do not know when a page is turned
export type ScreenSound = 'bookOpen' | 'bookClose' | 'pageTurn' | 'pick' | 'press' | 'back' | 'deny' | 'radio';
export interface GameSound extends SoundView {
  on: (e: SoundEvent, g: Game) => void;
  screen: (name: ScreenSound) => void;
}
export interface SoundRig {
  update: (g: Game, dt: number) => void;
  on: (e: SoundEvent, g: Game) => void;
}

// the parts on one mixer; the offline checks (src/dev/sound.ts) run the same ones
export function createRig(mix: Mixer): SoundRig {
  const desk = createDesk(mix);
  const parts = [
    createBody(desk),
    createFoes(desk),
    createHauntSound(desk),
    createRites(desk),
    createAmbience(desk),
    createScore(desk),
  ];
  let dive: Game | null = null;
  const enter = (g: Game): void => {
    if (g === dive) return;
    if (dive) mix.hush();
    dive = g;
    parts.forEach(p => p.reset());
  };
  return {
    update: (g, dt) => {
      enter(g);
      if (g.stage === 'out' || g.stage === 'dead') return;
      for (const p of parts) p.update(g, dt);
    },
    on: (e, g) => {
      enter(g);
      // the building is left behind, before the last music is handed over
      if (e.type === 'stage' && (e.stage === 'out' || e.stage === 'dead')) mix.hush();
      if (e.type === 'stage' && e.stage === 'dead') mix.play('down');
      for (const p of parts) p.on(e, g);
    },
  };
}

const DRAWN_AT = 44100; // Hz

export function createSound(): GameSound {
  // drawn while the title is up: an offline context needs no press. Without Web Audio (tests in node) there is no sound
  const bank = typeof OfflineAudioContext === 'undefined' ? null : createBank(SOUNDS, DRAWN_AT);
  let mix: Mixer | null = null;
  let rig: SoundRig | null = null;
  let loud = 1;
  const play = (name: SoundName): void => mix?.play(name);
  return {
    start: () => {
      if (mix) {
        mix.hold(false);
        return;
      }
      if (!bank || typeof AudioContext === 'undefined') return;
      const ac = new AudioContext({ latencyHint: 'interactive' });
      // on iOS a new context may still be asleep after the press that made it
      void ac.resume();
      mix = createMixer(ac, bank);
      mix.volume(loud);
      rig = createRig(mix);
    },
    hold: on => mix?.hold(on),
    setVolume: volume => {
      loud = volume;
      mix?.volume(volume);
    },
    update: (g, dt) => rig?.update(g, dt),
    on: (e, g) => rig?.on(e, g),
    screen: play,
  };
}
