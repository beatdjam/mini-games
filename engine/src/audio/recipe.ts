import { actx, noiseBuf } from './audioCore.ts';
import { pluckCached } from './pluck.ts';
import { connectSfx, DEFAULT_SFX_SEND } from './room.ts';
// engine: a sound written as a table of layers (the shape the game's synth recipe uses).
// One row is one layer: its type, filter, pitch, envelope, start, length and room send.
export type LayerType = 'noise' | 'sine' | 'triangle' | 'fm' | 'ks' | 'grain';
export interface LayerFilter {
  kind: BiquadFilterType;
  from: number; // Hz at the layer's start
  to?: number; // Hz where the sweep ends
  q?: number; // filter resonance
}
export interface LayerPitch {
  from: number; // Hz at the layer's start
  to?: number; // Hz where the pitch ends
  sweep?: number; // s; the move takes this long (defaults to the layer's length)
}
export interface LayerGain {
  peak: number; // 0..1
  attack?: number; // s; rise to the peak (defaults to 0.002)
  decayAt?: number; // s; the decay starts this far into the layer (defaults to the attack)
  decayTau?: number; // s; setTargetAtTime time constant; without it the layer ramps to silence by its end
  shape?: 'exp' | 'sin'; // 'sin' rises and falls as a sine hill
}
export interface LayerPartial {
  from: number; // Hz
  to?: number; // Hz
  gain: number; // peak of this partial
  decayTau?: number; // s; overrides the layer's decay
  sweep?: number; // s
  at?: number; // s from the layer's start (defaults to 0)
}
export interface LayerGrain {
  count: number; // fragments in the scatter
  from: number; // s; the window they fall in
  to: number;
  lenMin: number; // s
  lenMax: number;
  seed: number; // the same seed places the same fragments every run
}
export interface Layer {
  type: LayerType;
  filter?: LayerFilter;
  pitch?: LayerPitch;
  gain: LayerGain;
  partials?: readonly LayerPartial[]; // two or more voices inside one layer (a metal pair, a sparkle chord)
  fm?: { ratio: number; amount: number }; // modulator at pitch*ratio, amount Hz into the carrier
  grain?: LayerGrain;
  tremolo?: { hz: number; depth: number }; // amplitude modulation (the wingbeat)
  start?: number; // s
  dur: number; // s
  reverb?: number; // 0..1 send to the room
  pan?: number; // -1 left, 1 right
}
// ---- the scatter's fixed random ----
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export interface GrainPoint {
  at: number; // s from the layer's start
  len: number; // s
  gain: number; // relative level of this fragment
}
// where a layer's fragments fall; the same seed always gives the same points
export function grainPoints(g: LayerGrain): GrainPoint[] {
  const rng = mulberry32(g.seed);
  const points: GrainPoint[] = [];
  for (let i = 0; i < g.count; i++) {
    points.push({
      at: g.from + (g.to - g.from) * rng(),
      len: g.lenMin + (g.lenMax - g.lenMin) * rng(),
      gain: 0.3 + 0.7 * rng(),
    });
  }
  return points;
}
// ---- envelopes and filters ----
function envelope(ac: AudioContext, start: number, dur: number, spec: LayerGain, peak = spec.peak): GainNode {
  const g = ac.createGain();
  if (spec.shape === 'sin') {
    const points = 64;
    const curve = new Float32Array(points);
    for (let i = 0; i < points; i++) curve[i] = Math.max(0.0001, peak * Math.sin((Math.PI * i) / (points - 1)));
    g.gain.setValueCurveAtTime(curve, start, dur);
    return g;
  }
  const attack = spec.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, start);
  if (attack > 0) g.gain.linearRampToValueAtTime(peak, start + attack);
  else g.gain.setValueAtTime(peak, start);
  if (spec.decayTau !== undefined) {
    const decayAt = start + (spec.decayAt ?? attack);
    if (spec.decayAt !== undefined && spec.decayAt > attack) g.gain.setValueAtTime(peak, decayAt);
    g.gain.setTargetAtTime(0.0001, decayAt, spec.decayTau);
  } else g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  return g;
}
function filterNode(ac: AudioContext, start: number, dur: number, spec: LayerFilter): BiquadFilterNode {
  const f = ac.createBiquadFilter();
  f.type = spec.kind;
  f.Q.value = spec.q ?? 0.8;
  f.frequency.setValueAtTime(spec.from, start);
  if (spec.to !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(30, spec.to), start + dur);
  return f;
}
// amplitude modulation: an LFO bends a gain around 1 - depth/2, so a noise sweep can beat like a wingbeat
function tremoloNode(ac: AudioContext, start: number, dur: number, spec: NonNullable<Layer['tremolo']>) {
  const t = ac.createGain();
  t.gain.value = 1 - spec.depth / 2;
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = spec.hz;
  depth.gain.value = spec.depth / 2;
  lfo.connect(depth);
  depth.connect(t.gain);
  lfo.start(start);
  lfo.stop(start + dur + 0.02);
  return {
    node: t,
    stop: () => {
      lfo.disconnect();
      depth.disconnect();
      t.disconnect();
    },
  };
}
// ---- the layers ----
function playTone(
  start: number,
  layer: Layer,
  from: number,
  to: number | undefined,
  sweep: number,
  peak: number,
  decayTau?: number,
) {
  const ac = actx;
  if (!ac) return;
  const o = ac.createOscillator();
  o.type = layer.type === 'triangle' ? 'triangle' : 'sine';
  o.frequency.setValueAtTime(from, start);
  if (to !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + sweep);
  const g = envelope(ac, start, layer.dur, layer.gain, peak);
  if (decayTau !== undefined) {
    g.gain.cancelScheduledValues(start);
    g.gain.setValueAtTime(0.0001, start);
    const attack = layer.gain.attack ?? 0.002;
    g.gain.linearRampToValueAtTime(peak, start + attack);
    g.gain.setTargetAtTime(0.0001, start + attack, decayTau);
  }
  let f: BiquadFilterNode | null = null;
  if (layer.filter) {
    f = filterNode(ac, start, layer.dur, layer.filter);
    o.connect(f);
    f.connect(g);
  } else o.connect(g);
  const trem = layer.tremolo ? tremoloNode(ac, start, layer.dur, layer.tremolo) : null;
  if (trem) g.connect(trem.node);
  const detach = connectSfx(trem?.node ?? g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
  o.onended = () => {
    detach();
    o.disconnect();
    f?.disconnect();
    g.disconnect();
    trem?.stop();
  };
  o.start(start);
  o.stop(start + layer.dur + 0.02);
}
function playFm(start: number, layer: Layer, freq: number) {
  const ac = actx;
  if (!ac) return;
  const carrier = ac.createOscillator();
  const mod = ac.createOscillator();
  const depth = ac.createGain();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, start);
  const fm = layer.fm ?? { ratio: 0.5, amount: 0 };
  mod.type = 'sine';
  mod.frequency.value = freq * fm.ratio;
  depth.gain.value = fm.amount;
  mod.connect(depth);
  depth.connect(carrier.frequency);
  const g = envelope(ac, start, layer.dur, layer.gain);
  carrier.connect(g);
  const detach = connectSfx(g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
  carrier.onended = () => {
    detach();
    carrier.disconnect();
    mod.disconnect();
    depth.disconnect();
    g.disconnect();
  };
  carrier.start(start);
  mod.start(start);
  carrier.stop(start + layer.dur + 0.02);
  mod.stop(start + layer.dur + 0.02);
}
function playNoise(start: number, layer: Layer) {
  const ac = actx;
  if (!ac || !noiseBuf) return;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const g = envelope(ac, start, layer.dur, layer.gain);
  let f: BiquadFilterNode | null = null;
  if (layer.filter) {
    f = filterNode(ac, start, layer.dur, layer.filter);
    s.connect(f);
    f.connect(g);
  } else s.connect(g);
  const trem = layer.tremolo ? tremoloNode(ac, start, layer.dur, layer.tremolo) : null;
  if (trem) g.connect(trem.node);
  const detach = connectSfx(trem?.node ?? g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
  s.onended = () => {
    detach();
    s.disconnect();
    f?.disconnect();
    g.disconnect();
    trem?.stop();
  };
  s.start(start, Math.random() * 0.5);
  s.stop(start + layer.dur + 0.02);
}
function playGrain(start: number, layer: Layer) {
  const ac = actx;
  if (!ac || !noiseBuf || !layer.grain) return;
  for (const point of grainPoints(layer.grain)) {
    const at = start + point.at;
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const g = ac.createGain();
    g.gain.setValueAtTime(layer.gain.peak * point.gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + point.len);
    let f: BiquadFilterNode | null = null;
    if (layer.filter) {
      f = filterNode(ac, at, point.len, layer.filter);
      s.connect(f);
      f.connect(g);
    } else s.connect(g);
    const detach = connectSfx(g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
    s.onended = () => {
      detach();
      s.disconnect();
      f?.disconnect();
      g.disconnect();
    };
    s.start(at, Math.random() * 0.5);
    s.stop(at + point.len + 0.01);
  }
}
function playKs(start: number, layer: Layer) {
  const ac = actx;
  if (!ac) return;
  const g = ac.createGain();
  connectSfx(g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
  pluckCached(start, layer.pitch?.from ?? 220, layer.dur, layer.gain.peak, g, 0, layer.filter?.from);
}
// play one layer at time t (the audio clock)
export function playLayer(t: number, layer: Layer) {
  if (!actx) return;
  const start = t + (layer.start ?? 0);
  if (layer.type === 'grain') return playGrain(start, layer);
  if (layer.type === 'noise') return playNoise(start, layer);
  if (layer.type === 'ks') return playKs(start, layer);
  if (layer.type === 'fm') return playFm(start, layer, layer.pitch?.from ?? 220);
  const sweep = layer.pitch?.sweep ?? layer.dur;
  if (layer.partials) {
    for (const p of layer.partials)
      playTone(start + (p.at ?? 0), layer, p.from, p.to, p.sweep ?? sweep, layer.gain.peak * p.gain, p.decayTau);
    return;
  }
  const from = layer.pitch?.from ?? 220;
  playTone(start, layer, from, layer.pitch?.to, sweep, layer.gain.peak);
}
// a sound made of layers played together
export function playLayers(t: number, layers: readonly Layer[]) {
  layers.forEach(layer => playLayer(t, layer));
}
// A held sound: each layer rises over its own length and then keeps sounding until the returned stop runs. The cast
// and charge voice uses this; stopping it cuts the sound at once so the "cast stopped" sound can take over.
export type HeldHandle = () => void;
function heldLayer(start: number, layer: Layer): HeldHandle {
  const ac = actx;
  if (!ac) return () => {};
  const attack = layer.gain.attack ?? 0.1;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(layer.gain.peak, start + attack);
  let source: AudioScheduledSourceNode;
  let f: BiquadFilterNode | null = null;
  let trem: { node: GainNode; stop: () => void } | null = null;
  if (layer.type === 'noise') {
    const s = ac.createBufferSource();
    if (noiseBuf) s.buffer = noiseBuf;
    s.loop = true;
    source = s;
    if (layer.filter) {
      f = filterNode(ac, start, layer.dur, layer.filter);
      s.connect(f);
      f.connect(g);
    } else s.connect(g);
    s.start(start);
  } else {
    const o = ac.createOscillator();
    o.type = layer.type === 'triangle' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(layer.pitch?.from ?? 220, start);
    if (layer.pitch?.to !== undefined)
      o.frequency.exponentialRampToValueAtTime(Math.max(20, layer.pitch.to), start + (layer.pitch.sweep ?? layer.dur));
    source = o;
    if (layer.filter) {
      f = filterNode(ac, start, layer.dur, layer.filter);
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    o.start(start);
  }
  if (layer.tremolo) {
    trem = tremoloNode(ac, start, layer.dur, layer.tremolo);
    g.connect(trem.node);
  }
  const detach = connectSfx(trem?.node ?? g, layer.pan, layer.reverb ?? DEFAULT_SFX_SEND);
  source.onended = () => {
    detach();
    source.disconnect();
    f?.disconnect();
    g.disconnect();
    trem?.stop();
  };
  return () => {
    const now = ac.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0.0001, now, 0.01);
    source.stop(now + 0.12);
  };
}
export function playHeldLayers(t: number, layers: readonly Layer[]): HeldHandle {
  const stops = layers.map(layer => heldLayer(t + (layer.start ?? 0), layer));
  return () => stops.forEach(stop => stop());
}
