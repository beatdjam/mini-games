// The audio state the effect synth and the music player share: moving it here keeps audio.ts out of the music files' imports.
// All null until the first tap / click (browsers only allow audio after one), or when Web Audio is missing.
export let actx: AudioContext | null = null;
export let noiseBuf: AudioBuffer | null = null;
export let bgmVolume = 0.6;
// the effects bus all sound recipes connect to; the room (reverb) sits beside it
export let sfxMaster: GainNode | null = null;
// where the music bus connects: the room's compressor when a game asks for one, else the destination
export let mixOut: AudioNode | null = null;
// the room's send input: a voice connects here through a gain to reach the reverb
export let roomSend: GainNode | null = null;
// how much of the music bus goes to the room (0 when the game has no room)
export let musicRoomSend = 0;
// what the music player does when the room changes (it joins its bus to the new one); null until the music has started
export let onRoomChange: (() => void) | null = null;
export const setOnRoomChange = (fn: () => void) => (onRoomChange = fn);
export const setActx = (ac: AudioContext | null) => (actx = ac);
export const setNoiseBuf = (buf: AudioBuffer | null) => (noiseBuf = buf);
export const setBgmVolume = (v: number) => (bgmVolume = v);
export const setSfxMaster = (node: GainNode | null) => (sfxMaster = node);
export const setMixOut = (node: AudioNode | null) => (mixOut = node);
export const setRoomSend = (node: GainNode | null) => (roomSend = node);
export const setMusicRoomSend = (value: number) => (musicRoomSend = value);
