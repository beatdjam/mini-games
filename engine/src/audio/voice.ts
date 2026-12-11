import { actx, noiseBuf } from './audioCore.ts';
import { connectSfx, DEFAULT_SFX_SEND } from './room.ts';
// engine: one layer of a sound effect. A game stacks two or more of these to give a sound an attack, a body and a tail.
// Every layer uses a filter, an opening (or closing) lowpass envelope and an exponential decay.
export interface VoiceSpec {
  kind: 'tone' | 'noise';
  wave?: OscillatorType; // tone only
  frequency: number; // Hz: the tone's pitch, or the noise filter's start
  endFrequency?: number; // Hz: the pitch slides here, or the noise filter sweeps here
  sweep?: number; // s; the slide/sweep takes this long (defaults to duration)
  duration: number; // s
  volume: number; // peak gain
  attack?: number; // s; the rise to the peak (linear)
  filter?: BiquadFilterType; // noise only; tone layers always use a lowpass
  cutoff?: number; // Hz; the lowpass the layer starts at
  cutoffPeak?: number; // Hz; the lowpass opens here during the attack
  cutoffEnd?: number; // Hz; the lowpass closes here by the end
  open?: number; // s; the time to reach cutoffPeak
  q?: number; // filter resonance
  reverb?: number; // 0..1 send to the room
  pan?: number; // -1 left, 1 right
  delay?: number; // s before the layer starts
  decay?: 'exp'; // every layer decays exponentially; named in the game's table
}
// play one layer at time t (the audio clock)
export function playVoice(t: number, v: VoiceSpec) {
  if (!actx) return;
  const start = t + (v.delay || 0);
  const attack = v.attack ?? 0.002;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(v.volume, start + attack);
  g.gain.exponentialRampToValueAtTime(0.001, start + v.duration);
  if (v.kind === 'noise') {
    const s = actx.createBufferSource();
    s.buffer = noiseBuf;
    const f = actx.createBiquadFilter();
    f.type = v.filter || 'highpass';
    f.Q.value = v.q ?? 0.8;
    f.frequency.setValueAtTime(v.frequency, start);
    if (v.endFrequency)
      f.frequency.exponentialRampToValueAtTime(Math.max(40, v.endFrequency), start + (v.sweep ?? v.duration));
    s.connect(f);
    f.connect(g);
    connectSfx(g, v.pan, v.reverb ?? DEFAULT_SFX_SEND);
    s.start(start, Math.random() * 0.5);
    s.stop(start + v.duration + 0.02);
    return;
  }
  const o = actx.createOscillator();
  o.type = v.wave || 'sine';
  o.frequency.setValueAtTime(v.frequency, start);
  if (v.endFrequency)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, v.endFrequency), start + (v.sweep ?? v.duration));
  const f = actx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = v.q ?? 0.8;
  const c0 = v.cutoff ?? 12000;
  const cp = v.cutoffPeak ?? c0;
  const c1 = v.cutoffEnd ?? cp;
  f.frequency.setValueAtTime(c0, start);
  if (cp !== c0) f.frequency.exponentialRampToValueAtTime(cp, start + (v.open ?? attack));
  if (c1 !== cp) f.frequency.exponentialRampToValueAtTime(c1, start + v.duration);
  o.connect(f);
  f.connect(g);
  connectSfx(g, v.pan, v.reverb ?? DEFAULT_SFX_SEND);
  o.start(start);
  o.stop(start + v.duration + 0.02);
}
// a sound made of layers played together
export function playVoices(t: number, voices: readonly VoiceSpec[]) {
  voices.forEach(v => playVoice(t, v));
}
