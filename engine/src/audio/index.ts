// engine/audio: the public entry for the audio folder. Games import from here, not from the files inside.
// The names a game may use are re-exported below.

export {
  SFX,
  applySfxVolume,
  audioInit,
  audioNow,
  gunshot,
  noiseBurst,
  setVolumes,
  sfx,
  sfxLayers,
  sweepTone,
  tone,
  unlockAudio,
} from './audio.ts';
export { actx } from './audioCore.ts';
export { stopMusic, LAYER_MIX, MUSIC, MUSIC_STYLES, musicInit, musicVolume, setMusic, setMusicMix } from './music.ts';
export type { MusicPart, MusicStyle } from './music.ts';
export type { AmbienceSpec, AmbientBed, DrumKit, MelodyEvent, MelodyPart } from './musicInstruments.ts';
export { musicState, playStep } from './musicInstruments.ts';
export { impulseResponse, setRoom } from './room.ts';
export type { RoomSpec } from './room.ts';
export { playVoice, playVoices } from './voice.ts';
export type { VoiceSpec } from './voice.ts';
export { pluck } from './pluck.ts';
export { clearKsCache, ksBuffer, pluckCached } from './pluck.ts';
export { grainPoints, playHeldLayers, playLayer, playLayers } from './recipe.ts';
export type {
  GrainPoint,
  HeldHandle,
  Layer,
  LayerFilter,
  LayerGain,
  LayerGrain,
  LayerPartial,
  LayerPitch,
  LayerType,
} from './recipe.ts';
