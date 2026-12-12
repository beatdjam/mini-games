import { rand, randi } from '../core/util.ts';
import { actx, noiseBuf } from './audioCore.ts';
import { pluck, pluckCached } from './pluck.ts';
import {
  ARP_ATTACK,
  ARP_CUT_JITTER_MAX,
  ARP_CUT_JITTER_MIN,
  ARP_ECHOES,
  ARP_PEAK,
  ARP_STEPS,
  BASS_ATTACK,
  BASS_INTERVALS,
  BASS_PEAK,
  BASS_STEPS,
  BOSS_STAB_ATTACK,
  BOSS_STAB_CUT,
  BOSS_STAB_PEAK,
  BOSS_STAB_STEPS,
  DRIP_CUT,
  DRIP_F_END,
  DRIP_F_START,
  DRIP_LEN,
  DRIP_STOP,
  DRIP_SWEEP,
  DRIP_TICK_FREQ,
  DRIP_TICK_LEN,
  DRIP_TICK_VOL,
  DRIP_VOL,
  CLANK_CUT,
  CLANK_LEN,
  CLANK_PARTIALS,
  CLANK_PITCH_MAX,
  CLANK_PITCH_MIN,
  CLANK_Q,
  CLANK_STOP,
  CLANK_TICK_FREQ,
  CLANK_TICK_LEN,
  CLANK_TICK_VOL,
  CLANK_VOL,
  DRONE_ATTACK,
  DRONE_CUT,
  DRONE_DETUNE,
  DRONE_INTERVALS,
  DRONE_PEAK,
  DRUM_NOISE_STOP_PAD,
  GLITCH_ATTACK,
  GLITCH_CUT,
  GLITCH_PEAK,
  GLITCH_PROB,
  GLITCH_STEPS,
  HAT_FREQ,
  HAT_LEN,
  HAT_VOL,
  KICK_F_END,
  KICK_F_START,
  KICK_LEN,
  KICK_STOP,
  KICK_SWEEP,
  KICK_VOL,
  NOTE_DECAY_AT,
  NOTE_DECAY_TC,
  NOTE_DECAY_TC_MIN,
  NOTE_STOP_PAD,
  PAD_ATTACK,
  PAD_DETUNE,
  PAD_DOUBLE_DELAY,
  PAD_DOUBLE_LEVEL,
  PAD_PEAK,
  SCALES,
  SLOW_LAYER_BARS,
  SNARE_FREQ,
  SNARE_LEN,
  SNARE_VOL,
  STEPS_PER_BAR,
  TENSION_ATTACK,
  TENSION_CUT_MIN,
  TENSION_CUT_RANGE,
  TENSION_HAT_FREQ,
  TENSION_HAT_LEN,
  TENSION_HAT_VOL,
  TENSION_PEAK,
  TENSION_STAB_ATTACK,
  TENSION_STAB_CUT,
  TENSION_STAB_INTERVALS,
  TENSION_STAB_PEAK,
  TENSION_STAB_STEP,
  TENSION_STAB_STEPS,
  TENSION_STEPS,
  TENSION_SWEEP_BARS,
  WIND_CUT_END,
  WIND_CUT_PEAK,
  WIND_CUT_START,
  WIND_PEAK,
  WIND_PEAK_AT,
  WIND_Q,
  WIND_STOP_PAD,
} from './musicTune.ts';
// engine: the instruments of the procedural music player: one step's layers (pad / arp / bass / drums / tension)
// and the synth voices they play on. The player in music.ts decides the style and the mix.
export interface MusicPart {
  wave: OscillatorType;
  cut: number;
  pat: number[];
  echo?: boolean;
  len?: number; // steps; defaults to the layer's own length
  peak?: number; // defaults to the layer's own peak
  attack?: number; // s; defaults to the layer's own attack
  blend?: readonly { wave: OscillatorType; level: number }[]; // two waves on one note (sine + triangle)
  vel?: readonly number[]; // per-step level multiplier (a half-volume third beat)
}
export interface MelodyEvent {
  note: number; // MIDI note
  at: number; // step in the bar
  len: number; // steps it rings
}
// a drum kit's own tuning (an empty kit keeps the engine's defaults, so older styles sound the same)
export interface DrumKit {
  gain?: number; // multiplier on every drum hit's level (defaults to 1)
  kick?: { from: number; to: number; sweep: number; len: number }; // Hz, Hz, s, s
  snare?: { cut: number; len: number }; // bandpass centre (Hz), length (s)
  hat?: { cut: number; len: number }; // highpass cutoff (Hz), length (s)
}
// a continuous ambient bed (wind, rain, leaves, water): looped noise through a filter with a slow modulation
export interface AmbientBed {
  filter: 'lowpass' | 'bandpass' | 'highpass';
  cut: number; // Hz
  q?: number;
  peak: number; // level of the bed on the ambience layer
  bars?: number; // the bed runs this many bars before it starts again (defaults to 2)
  modHz?: number; // slow amplitude (and cutoff) modulation (Hz)
  modDepth?: number; // 0..1 of the peak the modulation swings
  sweep?: number; // Hz the cutoff swings by
}
// the thin ambience around a fight or a dungeon: seeded one-shots and continuous beds (both optional)
export interface AmbienceSpec {
  seed: number; // fixed seed: the irregular sounds fall on the same steps every run
  birds?: { from: number; to: number; peak: number; len: number };
  drips?: { from: number; to: number; peak: number; len: number };
  thunder?: { cut: number; peak: number; len: number };
  bells?: { peak: number; notes: readonly number[] };
  beds?: readonly AmbientBed[];
}
export interface MelodyPart {
  pluck?: boolean; // play with the Karplus-Strong string instead of an oscillator
  ks?: boolean; // pluck from the cached string buffer instead of the delay-line string
  wave?: OscillatorType;
  cut: number; // Hz; the lowpass on the voice (or on the string's loop)
  peak: number;
  attack: number;
  send?: number; // room send
  pan?: number; // -1 left, 1 right
  loop?: number; // steps in one pass of the line; events repeat from step 0 (defaults to one bar)
  vibrato?: { cents: number; hz: number }; // oscillator voices only
  events: readonly MelodyEvent[];
}
// tiny per-note variations so a line does not sound quantised; the seed makes them the same on every run
export interface Humanize {
  gain: number; // fraction of the note's volume (0.1 = +-10%)
  time: number; // seconds the note's start moves (0.005 = +-5ms)
  seed: number;
}
export interface MusicStyle {
  bpm: number;
  root: number;
  scale: string;
  prog: number[];
  progChords?: readonly (readonly number[])[]; // explicit triads per bar (semitones above the root), overriding prog
  oct?: number;
  padWave: OscillatorType;
  padCut: number;
  padPeak?: number;
  padAttack?: number;
  padVoices?: number; // 1 (default) or 2: a second, very slightly detuned copy of each chord voice
  padDetune?: number; // cents between the two pad voices
  padFm?: { ratio: number; amount: number }; // FM pad: modulator at ratio, amount Hz into the carrier
  padLead?: number; // s; the pad starts this far before its bar so the chord meets the bar smoothly
  send?: number; // how much of this song goes to the room (defaults to the game's music send)
  drone?: boolean;
  wind?: boolean;
  windLevel?: number; // multiplier on the wind swell's volume (defaults to 1)
  glitch?: boolean;
  boss?: boolean;
  arp?: MusicPart;
  bass?: MusicPart;
  mel?: MelodyPart;
  kick?: number[];
  snare?: number[];
  hat?: number[];
  clank?: number[];
  drip?: number[];
  kit?: DrumKit;
  ambience?: AmbienceSpec;
  human?: Humanize;
}

export const musicState: {
  want: { name: string; boss?: boolean } | null;
  name: string | null;
  st: MusicStyle | null;
  step: number;
  next: number;
  bus: GainNode | null;
  room: GainNode | null; // the music bus's send to the room; a song's `send` moves it
  layers: Record<string, GainNode>;
  mix: string | null;
  duck: number;
  timer: ReturnType<typeof setInterval> | null;
} = {
  want: null,
  name: null,
  st: null,
  step: 0,
  next: 0,
  bus: null,
  room: null,
  layers: {},
  mix: null,
  duck: 1,
  timer: null,
};
export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export function chordOf(st: MusicStyle, degree: number): number[] {
  const sc = SCALES[st.scale],
    n = sc.length;
  return [0, 2, 4].map(k => {
    const at = degree + k;
    return sc[((at % n) + n) % n] + 12 * Math.floor(at / n);
  });
}
// the chord of a bar: the style's explicit triads when it has them, else a degree of its scale
export function chordFor(st: MusicStyle, bar: number): readonly number[] {
  const chords = st.progChords;
  if (chords && chords.length) return chords[((bar % chords.length) + chords.length) % chords.length];
  return chordOf(st, st.prog[bar % st.prog.length]);
}
// deterministic 0..1 for a seed and an index (the same run always places the same small variations)
function humanUnit(seed: number, index: number): number {
  let h = (seed | 0) ^ Math.imul(index | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function humanize(st: MusicStyle, index: number): { gain: number; time: number } {
  const h = st.human;
  if (!h) return { gain: 1, time: 0 };
  return {
    gain: 1 + (humanUnit(h.seed, index) * 2 - 1) * h.gain,
    time: (humanUnit(h.seed + 1, index) * 2 - 1) * h.time,
  };
}
// what a step's layer functions need: the step in its bar, the chord of the bar and the pitch of the key
interface StepCtx {
  st: MusicStyle;
  step: number; // step since the song started
  s: number; // step in the bar
  bar: number;
  chord: readonly number[]; // MIDI notes of the bar's chord
  root: number; // MIDI note of the key's tonic, shifted by the style's octave
  t: number; // start time of the step (s)
  d: number; // length of a step (s)
}
export function playStep(st: MusicStyle, step: number, t: number, d: number) {
  const bar = Math.floor(step / STEPS_PER_BAR);
  const c: StepCtx = {
    st,
    step,
    s: step % STEPS_PER_BAR,
    bar,
    chord: chordFor(st, bar),
    root: st.root + 12 * (st.oct || 0),
    t,
    d,
  };
  // the order matters: playArp, playGlitch and the drums draw random numbers
  playPad(c);
  playDrone(c);
  playBossStab(c);
  playArp(c);
  playGlitch(c);
  playBass(c);
  playDrums(c);
  playTension(c);
  playMel(c);
  playAmbience(c);
}
// the chord, held for the whole bar. A style with padLead also schedules the next bar's pad that far before
// its bar, so the new chord is already sounding when the bar turns over and the seam disappears.
function playPad({ st, step, s, bar, t, d }: StepCtx) {
  if (s !== 0) return;
  const lead = st.padLead ?? 0;
  if (bar === 0) padBar(st, bar, t, d, step * 4);
  if (!lead) {
    if (bar !== 0) padBar(st, bar, t, d, step * 4);
    return;
  }
  padBar(st, bar + 1, t + d * STEPS_PER_BAR - lead, d, bar * STEPS_PER_BAR);
}
function padBar(st: MusicStyle, bar: number, t: number, d: number, humanIndex: number) {
  const chord = chordFor(st, bar);
  const dur = d * STEPS_PER_BAR + (st.padLead ?? 0);
  const peak = (st.padPeak ?? PAD_PEAK) * humanize(st, humanIndex).gain;
  const detune = st.padDetune ?? PAD_DETUNE;
  chord.forEach((c, i) => {
    const freq = midiHz(st.root + 12 + c);
    if (st.padFm)
      fmNote('pad', freq, t, dur, peak, st.padAttack ?? PAD_ATTACK, st.padCut, st.padFm.ratio, st.padFm.amount);
    else synthNote('pad', freq, t, dur, st.padWave, peak, st.padAttack ?? PAD_ATTACK, st.padCut, (i - 1) * detune);
    if ((st.padVoices ?? 1) > 1) {
      const cents = (i - 1) * detune - detune * 2;
      if (st.padFm)
        fmNote(
          'pad',
          freq * Math.pow(2, cents / 1200),
          t + PAD_DOUBLE_DELAY,
          dur,
          peak * PAD_DOUBLE_LEVEL,
          st.padAttack ?? PAD_ATTACK,
          st.padCut,
          st.padFm.ratio,
          st.padFm.amount,
        );
      else
        synthNote(
          'pad',
          freq,
          t + PAD_DOUBLE_DELAY,
          dur,
          st.padWave,
          peak * PAD_DOUBLE_LEVEL,
          st.padAttack ?? PAD_ATTACK,
          st.padCut,
          cents,
        );
    }
  });
}
// low drone and wind swell, restarted every SLOW_LAYER_BARS bars (both sound on the pad layer)
function playDrone({ st, s, bar, t, d }: StepCtx) {
  if (s !== 0 || bar % SLOW_LAYER_BARS !== 0) return;
  const len = d * STEPS_PER_BAR * SLOW_LAYER_BARS;
  if (st.drone)
    DRONE_INTERVALS.forEach(iv =>
      synthNote(
        'pad',
        midiHz(st.root - 12 + iv),
        t,
        len,
        'sawtooth',
        DRONE_PEAK,
        DRONE_ATTACK,
        DRONE_CUT,
        iv ? DRONE_DETUNE : -DRONE_DETUNE,
      ),
    );
  if (st.wind) windSwell(t, len, st.windLevel ?? 1);
}
// boss: a chord stab on every downbeat
function playBossStab({ st, s, chord, root, t, d }: StepCtx) {
  if (!st.boss || s !== 0) return;
  chord.forEach(c =>
    synthNote(
      'arp',
      midiHz(root + 24 + c),
      t,
      d * BOSS_STAB_STEPS,
      'sawtooth',
      BOSS_STAB_PEAK,
      BOSS_STAB_ATTACK,
      BOSS_STAB_CUT,
    ),
  );
}
// arp note from the pattern (a value past the chord's three notes goes up an octave), with its echoes
function playArp({ st, s, chord, root, t, d }: StepCtx) {
  const arp = st.arp;
  const a = arp && arp.pat[s];
  if (!arp || a === undefined || a < 0) return;
  const f = midiHz(root + 24 + chord[a % 3] + 12 * Math.floor(a / 3));
  const cut = arp.cut * rand(ARP_CUT_JITTER_MIN, ARP_CUT_JITTER_MAX);
  synthNote('arp', f, t, d * ARP_STEPS, arp.wave, ARP_PEAK, ARP_ATTACK, cut);
  if (arp.echo)
    ARP_ECHOES.forEach(e =>
      synthNote('arp', f, t + d * e.delay, d * ARP_STEPS, arp.wave, e.peak, ARP_ATTACK, cut * e.cutMul),
    );
}
// rare short high blip
function playGlitch({ st, chord, root, t, d }: StepCtx) {
  if (st.glitch && Math.random() < GLITCH_PROB)
    synthNote(
      'arp',
      midiHz(root + 36 + chord[randi(0, 2)] + randi(-1, 1)),
      t,
      d * GLITCH_STEPS,
      'square',
      GLITCH_PEAK,
      GLITCH_ATTACK,
      GLITCH_CUT,
    );
}
function playBass({ st, step, s, chord, root, t, d }: StepCtx) {
  const bass = st.bass;
  const bn = bass && bass.pat[s];
  if (!bass || !bn) return;
  const h = humanize(st, step * 4 + 1);
  const freq = midiHz(root - 12 + chord[0] + BASS_INTERVALS[bn]);
  const peak = (bass.peak ?? BASS_PEAK) * h.gain * (bass.vel?.[s] ?? 1);
  const dur = d * (bass.len ?? BASS_STEPS);
  const att = bass.attack ?? BASS_ATTACK;
  if (bass.blend) {
    for (const voice of bass.blend)
      synthNote('bass', freq, t + h.time, dur, voice.wave, peak * voice.level, att, bass.cut);
    return;
  }
  synthNote('bass', freq, t + h.time, dur, bass.wave, peak, att, bass.cut);
}
function playDrums({ st, step, s, t }: StepCtx) {
  const h = humanize(st, step * 4 + 2);
  const at = t + h.time;
  const kit = st.kit;
  const gain = h.gain * (kit?.gain ?? 1);
  if (st.kick && st.kick[s]) drumKick(at, gain, kit?.kick);
  if (st.snare && st.snare[s])
    drumNoise(at, kit?.snare?.len ?? SNARE_LEN, SNARE_VOL * gain, 'bandpass', kit?.snare?.cut ?? SNARE_FREQ);
  if (st.hat && st.hat[s])
    drumNoise(at, kit?.hat?.len ?? HAT_LEN, HAT_VOL * gain, 'highpass', kit?.hat?.cut ?? HAT_FREQ);
  if (st.clank && st.clank[s]) drumClank(at, gain);
  if (st.drip && st.drip[s]) drumDrip(at, gain);
}
// the thin ambience: continuous beds that restart every few bars, plus seeded one-shots so the irregular sounds are
// the same on every run. Everything goes to the ambience layer, which the mix brings in with the song.
function playAmbience({ st, s, bar, t, d }: StepCtx) {
  const amb = st.ambience;
  if (!amb) return;
  for (const bed of amb.beds ?? []) {
    const bars = bed.bars ?? SLOW_LAYER_BARS;
    if (s === 0 && bar % bars === 0) ambienceBed(bed, t, d * STEPS_PER_BAR * bars);
  }
  const unit = (i: number) => humanUnit(amb.seed, bar * 16 + i);
  if (amb.birds && unit(0) < 0.55) {
    const at = Math.floor(unit(1) * STEPS_PER_BAR);
    if (s === at) ambBird(t, amb.birds);
    if (unit(2) < 0.35) {
      const at2 = Math.floor(unit(3) * STEPS_PER_BAR);
      if (s === at2) ambBird(t, amb.birds);
    }
  }
  if (amb.drips && bar % 2 === 0 && unit(4) < 0.8 && s === Math.floor(unit(5) * STEPS_PER_BAR)) ambDrip(t, amb.drips);
  if (amb.thunder && bar % 8 === 0 && unit(6) < 0.75 && s === Math.floor(unit(7) * STEPS_PER_BAR))
    ambThunder(t, amb.thunder);
  if (amb.bells && bar % 4 === 0 && unit(8) < 0.9) {
    const at = Math.floor(unit(9) * STEPS_PER_BAR);
    if (s === at) ambBell(t, amb.bells);
    if (s === (at + 2) % STEPS_PER_BAR) ambBell(t + 0.02, amb.bells);
  }
}
// tension layer (silent unless the mix brings it up): always scheduled so it can fade in mid-bar
function playTension({ s, bar, chord, root, t, d }: StepCtx) {
  const sweep = ((bar % TENSION_SWEEP_BARS) * STEPS_PER_BAR + s) / (TENSION_SWEEP_BARS * STEPS_PER_BAR); // filter opens over the sweep, then resets
  synthNote(
    'tension',
    midiHz(root - 12 + chord[0] + (s % 4 === 2 ? 12 : 0)),
    t,
    d * TENSION_STEPS,
    'sawtooth',
    TENSION_PEAK,
    TENSION_ATTACK,
    TENSION_CUT_MIN + TENSION_CUT_RANGE * sweep,
  );
  if (s % 2 === 1) drumNoise(t, TENSION_HAT_LEN, TENSION_HAT_VOL, 'highpass', TENSION_HAT_FREQ, 'tension');
  if (s === TENSION_STAB_STEP && bar % 2 === 1)
    TENSION_STAB_INTERVALS.forEach(iv =>
      synthNote(
        'tension',
        midiHz(root + 12 + chord[0] + iv),
        t,
        d * TENSION_STAB_STEPS,
        'square',
        TENSION_STAB_PEAK,
        TENSION_STAB_ATTACK,
        TENSION_STAB_CUT,
      ),
    );
}
// the melody layer: an explicit note line, either a plucked string or an oscillator, played on the mel layer.
// With `loop`, the line runs over that many steps and starts again at 0; without it, one bar (the older shape).
function playMel({ st, step, t, d }: StepCtx) {
  const mel = st.mel;
  if (!mel) return;
  const pos = step % (mel.loop ?? STEPS_PER_BAR);
  const h = humanize(st, step * 4 + 3);
  for (const event of mel.events) {
    if (event.at !== pos) continue;
    const freq = midiHz(event.note);
    const dur = d * event.len;
    const dest = melDest(mel.pan);
    if (mel.pluck) {
      if (mel.ks) pluckCached(t + h.time, freq, dur, mel.peak * h.gain, dest, mel.send, mel.cut);
      else pluck(t + h.time, freq, dur, mel.peak * h.gain, dest, mel.send, mel.cut);
    } else
      synthNote(
        'mel',
        freq,
        t + h.time,
        dur,
        mel.wave ?? 'triangle',
        mel.peak * h.gain,
        mel.attack,
        mel.cut,
        undefined,
        mel.vibrato,
      );
  }
}
// a melody's output: the mel layer through one shared panner when the line asks for a side
const melPanners = new Map<number, StereoPannerNode>();
function melDest(pan?: number): AudioNode {
  const layer = musicState.layers.mel;
  const ac = actx;
  if (!pan || !ac || typeof ac.createStereoPanner !== 'function') return layer;
  const at = Math.max(-1, Math.min(1, pan));
  const found = melPanners.get(at);
  if (found) return found;
  const p = ac.createStereoPanner();
  p.pan.value = at;
  p.connect(layer);
  melPanners.set(at, p);
  return p;
}
// metallic hit: two inharmonic square partials through a resonant bandpass, plus a noise tick
export function drumClank(t: number, gain = 1) {
  const ac = actx;
  if (!ac) return;
  CLANK_PARTIALS.forEach(fq => {
    const o = ac.createOscillator(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    o.type = 'square';
    o.frequency.value = fq * rand(CLANK_PITCH_MIN, CLANK_PITCH_MAX);
    f.type = 'bandpass';
    f.frequency.value = CLANK_CUT;
    f.Q.value = CLANK_Q;
    g.gain.setValueAtTime(CLANK_VOL * gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + CLANK_LEN);
    o.connect(f);
    f.connect(g);
    g.connect(musicState.layers.drums);
    o.start(t);
    o.stop(t + CLANK_STOP);
  });
  drumNoise(t, CLANK_TICK_LEN, CLANK_TICK_VOL * gain, 'bandpass', CLANK_TICK_FREQ);
}
// water drop: a short sine that falls in pitch, with a tiny high noise tick
export function drumDrip(t: number, gain = 1) {
  const ac = actx;
  if (!ac) return;
  const o = ac.createOscillator(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(DRIP_F_START, t);
  o.frequency.exponentialRampToValueAtTime(DRIP_F_END, t + DRIP_SWEEP);
  f.type = 'lowpass';
  f.frequency.value = DRIP_CUT;
  g.gain.setValueAtTime(DRIP_VOL * gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + DRIP_LEN);
  o.connect(f);
  f.connect(g);
  g.connect(musicState.layers.drums);
  o.start(t);
  o.stop(t + DRIP_STOP);
  drumNoise(t, DRIP_TICK_LEN, DRIP_TICK_VOL * gain, 'highpass', DRIP_TICK_FREQ);
}
// wind: long noise swell with a slowly sweeping lowpass
export function windSwell(t: number, dur: number, level = 1) {
  if (!actx) return;
  const s = actx.createBufferSource(),
    f = actx.createBiquadFilter(),
    g = actx.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = 'lowpass';
  f.Q.value = WIND_Q;
  f.frequency.setValueAtTime(WIND_CUT_START, t);
  f.frequency.linearRampToValueAtTime(WIND_CUT_PEAK, t + dur * 0.5);
  f.frequency.linearRampToValueAtTime(WIND_CUT_END, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(WIND_PEAK * level, t + dur * WIND_PEAK_AT);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(musicState.layers.pad);
  s.start(t);
  s.stop(t + dur + WIND_STOP_PAD);
}
// a short sine that rises then falls (a bird's chirp) on the ambience layer
function ambBird(t: number, spec: { from: number; to: number; peak: number; len: number }) {
  const ac = actx;
  if (!ac) return;
  const half = spec.len / 2;
  [
    { at: t, from: spec.from, to: spec.to },
    { at: t + half, from: spec.to, to: spec.from },
  ].forEach(({ at, from, to }) => {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + half);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(spec.peak, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, at + half);
    o.connect(g);
    g.connect(musicState.layers.amb);
    o.start(at);
    o.stop(at + half + 0.01);
  });
}
// a falling sine drop on the ambience layer
function ambDrip(t: number, spec: { from: number; to: number; peak: number; len: number }) {
  const ac = actx;
  if (!ac) return;
  const o = ac.createOscillator(),
    g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(spec.from, t);
  o.frequency.exponentialRampToValueAtTime(spec.to, t + spec.len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(spec.peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + spec.len);
  o.connect(g);
  g.connect(musicState.layers.amb);
  o.start(t);
  o.stop(t + spec.len + 0.02);
}
// a low, long noise rumble on the ambience layer
function ambThunder(t: number, spec: { cut: number; peak: number; len: number }) {
  const ac = actx;
  if (!ac || !noiseBuf) return;
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.value = spec.cut;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(spec.peak, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, t + spec.len);
  s.connect(f);
  f.connect(g);
  g.connect(musicState.layers.amb);
  s.start(t);
  s.stop(t + spec.len + 0.02);
}
// a short bell sparkle on the ambience layer (the lake's glints)
function ambBell(t: number, spec: { peak: number; notes: readonly number[] }) {
  const ac = actx;
  if (!ac) return;
  spec.notes.forEach((hz, i) => {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(spec.peak, t + 0.01 + i * 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + i * 0.04);
    o.connect(g);
    g.connect(musicState.layers.amb);
    o.start(t);
    o.stop(t + 0.24 + i * 0.04);
  });
}
// a continuous noise bed: a filter with a slow amplitude (and cutoff) swing, faded in and out at its seams
function ambienceBed(bed: AmbientBed, t: number, dur: number) {
  const ac = actx;
  if (!ac || !noiseBuf) return;
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    mod = ac.createGain(),
    env = ac.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = bed.filter;
  f.frequency.value = bed.cut;
  f.Q.value = bed.q ?? 1;
  const depth = bed.modDepth ?? 0;
  mod.gain.value = bed.peak * (1 - depth / 2);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(1, t + 0.5);
  env.gain.setValueAtTime(1, t + dur - 0.5);
  env.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.connect(f);
  f.connect(mod);
  mod.connect(env);
  env.connect(musicState.layers.amb);
  if (bed.modHz && depth > 0) {
    const lfo = ac.createOscillator(),
      amp = ac.createGain();
    lfo.frequency.value = bed.modHz;
    amp.gain.value = bed.peak * (depth / 2);
    lfo.connect(amp);
    amp.connect(mod.gain);
    if (bed.sweep) {
      const freq = ac.createGain();
      freq.gain.value = bed.sweep / 2;
      lfo.connect(freq);
      freq.connect(f.frequency);
    }
    lfo.start(t);
    lfo.stop(t + dur + 0.02);
  }
  s.start(t);
  s.stop(t + dur + 0.02);
}
// an FM voice: a sine carrier whose frequency a second sine bends through a gain (the pad's metal colour)
export function fmNote(
  layer: string,
  freq: number,
  t: number,
  dur: number,
  peak: number,
  att: number,
  cut: number,
  ratio: number,
  amount: number,
) {
  if (!actx) return;
  const carrier = actx.createOscillator(),
    mod = actx.createOscillator(),
    depth = actx.createGain(),
    f = actx.createBiquadFilter(),
    g = actx.createGain();
  carrier.type = 'sine';
  carrier.frequency.value = freq;
  mod.type = 'sine';
  mod.frequency.value = freq * ratio;
  depth.gain.value = amount;
  mod.connect(depth);
  depth.connect(carrier.frequency);
  f.type = 'lowpass';
  f.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + att);
  g.gain.setTargetAtTime(0.0001, t + Math.max(att, dur * NOTE_DECAY_AT), dur * NOTE_DECAY_TC + NOTE_DECAY_TC_MIN);
  carrier.connect(f);
  f.connect(g);
  g.connect(musicState.layers[layer]);
  carrier.start(t);
  mod.start(t);
  carrier.stop(t + dur + NOTE_STOP_PAD);
  mod.stop(t + dur + NOTE_STOP_PAD);
}
export function synthNote(
  layer: string,
  freq: number,
  t: number,
  dur: number,
  wave: OscillatorType,
  peak: number,
  att: number,
  cut: number,
  detune?: number,
  vibrato?: { cents: number; hz: number },
) {
  if (!actx) return;
  const o = actx.createOscillator(),
    f = actx.createBiquadFilter(),
    g = actx.createGain();
  o.type = wave;
  o.frequency.value = freq;
  if (detune) o.detune.value = detune;
  f.type = 'lowpass';
  f.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + att);
  g.gain.setTargetAtTime(0.0001, t + Math.max(att, dur * NOTE_DECAY_AT), dur * NOTE_DECAY_TC + NOTE_DECAY_TC_MIN);
  o.connect(f);
  f.connect(g);
  g.connect(musicState.layers[layer]);
  o.start(t);
  o.stop(t + dur + NOTE_STOP_PAD);
  if (vibrato) {
    const lfo = actx.createOscillator(),
      depth = actx.createGain();
    lfo.frequency.value = vibrato.hz;
    depth.gain.value = vibrato.cents;
    lfo.connect(depth);
    depth.connect(o.detune);
    lfo.start(t);
    lfo.stop(t + dur + NOTE_STOP_PAD);
  }
}
export function drumKick(t: number, gain = 1, spec?: { from: number; to: number; sweep: number; len: number }) {
  if (!actx) return;
  const o = actx.createOscillator(),
    g = actx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(spec?.from ?? KICK_F_START, t);
  o.frequency.exponentialRampToValueAtTime(spec?.to ?? KICK_F_END, t + (spec?.sweep ?? KICK_SWEEP));
  const len = spec?.len ?? KICK_LEN;
  g.gain.setValueAtTime(KICK_VOL * gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g);
  g.connect(musicState.layers.drums);
  o.start(t);
  o.stop(t + Math.max(KICK_STOP, len, spec?.sweep ?? 0) + 0.02);
}
export function drumNoise(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, layer?: string) {
  if (!actx) return;
  const s = actx.createBufferSource(),
    f = actx.createBiquadFilter(),
    g = actx.createGain();
  s.buffer = noiseBuf;
  f.type = type;
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(musicState.layers[layer || 'drums']);
  s.start(t);
  s.stop(t + dur + DRUM_NOISE_STOP_PAD);
}
