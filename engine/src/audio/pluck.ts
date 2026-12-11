import { actx, noiseBuf } from './audioCore.ts';
import { connectRoom, DEFAULT_SFX_SEND } from './room.ts';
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
