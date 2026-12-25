import { actx, noiseBuf } from './audioCore.ts';
import { connectRoom, DEFAULT_SFX_SEND } from './room.ts';
// a Karplus-Strong string computed once into an AudioBuffer, kept for that pitch and cutoff: the same note is never
// remade
const KS_SECONDS = 1.2; // length of a string's buffer (s)
const ksCache = new Map<string, AudioBuffer>();
export function ksBuffer(ac: AudioContext, frequency: number, cutoff = 4000): AudioBuffer {
  const key = `${frequency.toFixed(2)}:${cutoff}`;
  const found = ksCache.get(key);
  if (found) return found;
  const period = Math.max(2, Math.round(ac.sampleRate / Math.max(20, frequency)));
  const length = Math.max(period + 1, Math.floor(ac.sampleRate * KS_SECONDS));
  const buf = ac.createBuffer(1, length, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < period; i++) d[i] = Math.random() * 2 - 1;
  // a one-pole lowpass inside the loop darkens the string as it rings
  const a = 1 - Math.exp((-2 * Math.PI * Math.max(40, cutoff)) / ac.sampleRate);
  let lp = 0;
  for (let i = period; i < length; i++) {
    lp += a * (d[i - period] - lp);
    d[i] = 0.996 * lp;
  }
  ksCache.set(key, buf);
  return buf;
}
export function clearKsCache() {
  ksCache.clear();
}
// the cached string played once: a buffer source whose envelope fades the ring out
export function pluckCached(
  t: number,
  frequency: number,
  duration: number,
  volume: number,
  out: AudioNode,
  reverb?: number,
  cutoff?: number,
) {
  const ac = actx;
  if (!ac) return;
  const src = ac.createBufferSource();
  src.buffer = ksBuffer(ac, frequency, cutoff);
  const g = ac.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.setTargetAtTime(0.0001, t + duration * 0.7, duration * 0.25 + 0.02);
  src.connect(g);
  g.connect(out);
  const room = connectRoom(g, reverb ?? DEFAULT_SFX_SEND);
  src.onended = () => {
    src.disconnect();
    g.disconnect();
    room?.disconnect();
  };
  src.start(t);
  src.stop(t + duration + KS_SECONDS * 0.05);
}
// engine: a plucked string (Karplus-Strong): a very short noise burst excites a delay line whose feedback decays
// exponentially. The delay time is one period of the note, so the loop rings at the note's pitch.
export function pluck(
  t: number,
  frequency: number,
  duration: number,
  volume: number,
  out: AudioNode,
  reverb?: number,
  cutoff = 4000,
) {
  const ac = actx;
  if (!ac) return;
  const period = 1 / Math.max(20, frequency);
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const delay = ac.createDelay(1);
  delay.delayTime.value = period;
  const loopFilter = ac.createBiquadFilter();
  loopFilter.type = 'lowpass';
  loopFilter.frequency.value = cutoff;
  const feedback = ac.createGain();
  feedback.gain.setValueAtTime(0.996, t);
  feedback.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  const g = ac.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(delay);
  delay.connect(loopFilter);
  loopFilter.connect(feedback);
  feedback.connect(delay);
  delay.connect(g);
  g.connect(out);
  connectRoom(g, reverb ?? DEFAULT_SFX_SEND);
  src.start(t, Math.random() * 0.4);
  src.stop(t + Math.min(0.02, period));
}
