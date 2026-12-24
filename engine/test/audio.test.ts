import { expect, test, vi } from 'vitest';
import {
  SFX,
  actx,
  audioInit,
  audioNow,
  noiseBurst,
  setVolumes,
  sfx,
  sfxLayers,
  sweepTone,
  unlockAudio,
} from '../src/audio/audio.ts';
import { bgmVolume, mixOut, setActx, sfxMaster } from '../src/audio/audioCore.ts';
import { clearKsCache, ksBuffer, pluck, pluckCached } from '../src/audio/pluck.ts';
import { grainPoints, playHeldLayers, playLayers, type Layer } from '../src/audio/recipe.ts';
import { setRoom } from '../src/audio/room.ts';
import { playVoices } from '../src/audio/voice.ts';
import {
  LAYER_MIX,
  MUSIC,
  MUSIC_STYLES,
  type MusicStyle,
  bossArrangement,
  chordOf,
  musicInit,
  musicState,
  musicVolume,
  playStep,
  setMusic,
  setMusicMix,
  stopMusic,
} from '../src/audio/music.ts';
import { eq, near, ok } from './helpers.ts';

// ---------- audio ----------
test('music: the game decides the fallback style and the mix; without them nothing breaks', () => {
  audioInit();
  ok(actx && musicState.bus, 'music bus');
  const calm: MusicStyle = { bpm: 80, root: 40, scale: 'minor', prog: [0, 3], padWave: 'sine', padCut: 800 };
  const rush: MusicStyle = { ...calm, bpm: 120 };
  Object.assign(MUSIC_STYLES, { calm, rush });
  Object.assign(LAYER_MIX, {
    soft: { pad: 1, arp: 0, bass: 0, drums: 0, tension: 0 },
    loud: { pad: 1, arp: 1, bass: 1, drums: 1, tension: 1 },
  });
  // not filled in by the game: an unknown name plays nothing, a known one plays without a mix change, an unknown mix is ignored
  setMusic('nowhere');
  eq(musicState.st, null, 'no fallback: nothing plays');
  eq(musicState.name, null);
  setMusic('calm');
  eq(musicState.st, calm);
  eq(musicState.mix, null, 'no mixOf: the mix is left alone');
  setMusicMix('missing');
  eq(musicState.mix, null, 'a mix the game does not have is ignored');
  // filled in: the fallback style, and the mix that mixOf names for the name and the boss flag
  const asked: string[] = [];
  Object.assign(MUSIC, {
    fallback: 'calm',
    mixOf: (name: string, boss: boolean) => {
      asked.push(name + (boss ? ':boss' : ''));
      return boss || name === 'rush' ? 'loud' : 'soft';
    },
  });
  setMusic('nowhere');
  eq(musicState.st, calm, 'unknown name: the fallback style');
  eq(musicState.name, 'nowhere');
  eq(musicState.mix, 'soft');
  setMusic('rush');
  eq(musicState.st, rush);
  eq(musicState.mix, 'loud');
  setMusic('calm', true);
  ok(musicState.st && musicState.st.boss, 'boss arrangement');
  eq(musicState.st!.bpm, Math.round(calm.bpm * 1.3));
  eq(musicState.name, 'calm:boss');
  eq(musicState.mix, 'loud');
  eq(asked.join(','), 'nowhere,rush,calm:boss');
  setMusic('calm');
  eq(musicState.mix, 'soft');
  // fadeOf: how fast each mix comes in
  const fades: string[] = [];
  const keepFade = MUSIC.fadeOf;
  MUSIC.fadeOf = (mix: string) => {
    fades.push(mix);
    return 0.1;
  };
  setMusicMix('loud');
  eq(fades.join(','), 'loud', 'fadeOf is asked for the mix that comes in');
  MUSIC.fadeOf = keepFade;
  Object.assign(MUSIC, { fallback: null, mixOf: () => null });
  delete MUSIC_STYLES.calm;
  delete MUSIC_STYLES.rush;
  delete LAYER_MIX.soft;
  delete LAYER_MIX.loud;
});

test('a chord degree below the tonic stays below it', () => {
  audioInit();
  const st: MusicStyle = { bpm: 80, root: 50, scale: 'dorian', prog: [0, -1, 3, 4], padWave: 'sine', padCut: 800 };
  eq(chordOf(st, 0).join(','), '0,3,7', 'Dm');
  eq(chordOf(st, -1).join(','), '-2,2,5', 'C one octave down');
  eq(chordOf(st, 3).join(','), '5,9,12', 'G');
});

test('the boss arrangement of a melody-led style keeps the line and adds drums, not an arp', () => {
  audioInit();
  const line = [{ note: 62, at: 0, len: 4 }];
  const st: MusicStyle = {
    bpm: 100,
    root: 50,
    scale: 'dorian',
    prog: [0],
    padWave: 'triangle',
    padCut: 900,
    mel: { pluck: true, cut: 3000, peak: 0.16, attack: 0, events: line },
  };
  const boss = bossArrangement(st);
  eq(boss.bpm, 130, '30% faster');
  eq(boss.mel!.events, line, 'the same melody');
  eq(boss.arp, undefined, 'no new arp line');
  ok(boss.kick && boss.snare && boss.hat, 'more drums');
});

test('a looping melody, a two-voice pad, human timing, vibrato and a drip all schedule without errors', () => {
  audioInit();
  const ac = actx;
  ok(ac);
  if (!ac) return;
  const st: MusicStyle = {
    bpm: 120,
    root: 50,
    scale: 'dorian',
    prog: [0, -1, 3, 4],
    padWave: 'triangle',
    padCut: 800,
    padVoices: 2,
    padDetune: 6,
    mel: {
      wave: 'sine',
      cut: 2200,
      peak: 0.1,
      attack: 0.05,
      loop: 32,
      vibrato: { cents: 7, hz: 5 },
      events: [{ note: 62, at: 20, len: 4 }],
    },
    bass: { wave: 'sine', cut: 300, pat: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0] },
    kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    drip: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    human: { gain: 0.1, time: 0.005, seed: 1 },
  };
  for (let step = 0; step < 40; step++) playStep(st, step, ac.currentTime + 0.01, 0.1);
  ok(true, 'played two bars without throwing');
});

test('a sound pans to the side it is given, and the middle goes through no panner', () => {
  audioInit();
  ok(actx);
  const made: StereoPannerNode[] = [];
  const real = AudioContext.prototype.createStereoPanner;
  AudioContext.prototype.createStereoPanner = function (this: AudioContext) {
    const panner = real.call(this);
    made.push(panner);
    return panner;
  };
  const lastPan = (): number => made[made.length - 1].pan.value;
  try {
    sweepTone(0, 'sine', 440, 220, 0.05, 0.05, undefined, -0.6);
    near(lastPan(), -0.6, 1e-6, 'the panner takes the pan it is given');
    noiseBurst(0, 0.05, 0.05, 'lowpass', 1000, 500, undefined, 0.4);
    near(lastPan(), 0.4, 1e-6);
    // no pan (and a pan of 0) goes straight to the bus: no panner, so the level is the one it always was
    const before = made.length;
    sweepTone(0, 'sine', 440, 220, 0.05, 0.05);
    sweepTone(0, 'sine', 440, 220, 0.05, 0.05, undefined, 0);
    expect(made.length, 'no panner for the middle').toBe(before);
  } finally {
    AudioContext.prototype.createStereoPanner = real;
  }
});

test('the room builds a dark synthesized impulse and a lowpassed wet return', () => {
  audioInit();
  const convs: ConvolverNode[] = [];
  const filters: BiquadFilterNode[] = [];
  const realConv = AudioContext.prototype.createConvolver;
  const realFilter = AudioContext.prototype.createBiquadFilter;
  AudioContext.prototype.createConvolver = function (this: AudioContext) {
    const conv = realConv.call(this);
    convs.push(conv);
    return conv;
  };
  AudioContext.prototype.createBiquadFilter = function (this: AudioContext) {
    const filter = realFilter.call(this);
    filters.push(filter);
    return filter;
  };
  try {
    setRoom({ seconds: 1.2, decay: 2.6, damping: 3200, wet: 0.32, musicSend: 0.18 });
    eq(convs.length, 1, 'one convolver');
    const buf = convs[0]!.buffer;
    ok(buf, 'the impulse is filled in');
    near(buf!.duration, 1.2, 0.01, 'the impulse is about 1.2 s');
    const d = buf!.getChannelData(0);
    ok(Math.abs(d[10]!) > Math.abs(d[d.length - 20]!), 'the tail dies away');
    ok(
      filters.some(f => f.type === 'lowpass' && Math.abs(f.frequency.value - 3200) < 1),
      'the wet return is lowpassed',
    );
  } finally {
    setRoom(null);
    AudioContext.prototype.createConvolver = realConv;
    AudioContext.prototype.createBiquadFilter = realFilter;
  }
});

test('layered voices open a lowpass and decay exponentially', () => {
  audioInit();
  setRoom({ seconds: 1.2, decay: 2.6, damping: 3200, wet: 0.32, musicSend: 0.18 });
  const ramps: number[] = [];
  const filters: BiquadFilterNode[] = [];
  const realRamp = AudioParam.prototype.exponentialRampToValueAtTime;
  const realFilter = AudioContext.prototype.createBiquadFilter;
  AudioParam.prototype.exponentialRampToValueAtTime = function (this: AudioParam, value: number, time: number) {
    ramps.push(value);
    return realRamp.call(this, value, time);
  };
  AudioContext.prototype.createBiquadFilter = function (this: AudioContext) {
    const filter = realFilter.call(this);
    filters.push(filter);
    return filter;
  };
  try {
    playVoices(0, [
      {
        kind: 'tone',
        wave: 'triangle',
        frequency: 880,
        endFrequency: 616,
        duration: 0.15,
        sweep: 0.09,
        volume: 0.125,
        attack: 0.002,
        cutoff: 6000,
        cutoffEnd: 1500,
        reverb: 0.15,
        decay: 'exp',
      },
      { kind: 'noise', filter: 'highpass', frequency: 2500, duration: 0.06, volume: 0.5, reverb: 0.15, decay: 'exp' },
    ]);
    ok(ramps.includes(0.001), 'the layers decay exponentially to silence');
    ok(
      filters.some(f => f.type === 'lowpass'),
      'the tone has a lowpass',
    );
    ok(
      filters.some(f => f.type === 'highpass'),
      'the noise has its own filter',
    );
  } finally {
    setRoom(null);
    AudioParam.prototype.exponentialRampToValueAtTime = realRamp;
    AudioContext.prototype.createBiquadFilter = realFilter;
  }
});

test('a plucked voice rings through a delay line at the note pitch', () => {
  audioInit();
  ok(actx, 'audio');
  const delays: DelayNode[] = [];
  const realDelay = AudioContext.prototype.createDelay;
  AudioContext.prototype.createDelay = function (this: AudioContext, maxDelayTime: number) {
    const delay = realDelay.call(this, maxDelayTime);
    delays.push(delay);
    return delay;
  };
  try {
    pluck(0, 440, 0.4, 0.2, actx!.destination);
    eq(delays.length, 1, 'one delay line');
    near(delays[0]!.delayTime.value, 1 / 440, 1e-4, 'the delay is one period of the note');
  } finally {
    AudioContext.prototype.createDelay = realDelay;
  }
});

test('a cached string is computed once for its pitch and replayed from the buffer', () => {
  audioInit();
  ok(actx, 'audio');
  clearKsCache();
  let made = 0;
  const realBuffer = AudioContext.prototype.createBuffer;
  AudioContext.prototype.createBuffer = function (this: AudioContext, channels: number, length: number, rate: number) {
    made++;
    return realBuffer.call(this, channels, length, rate);
  };
  try {
    pluckCached(0, 1234.56, 0.4, 0.2, actx!.destination);
    pluckCached(0.1, 1234.56, 0.4, 0.2, actx!.destination);
    eq(made, 1, 'the second play reuses the pitch buffer');
    pluckCached(0.2, 987.65, 0.4, 0.2, actx!.destination);
    eq(made, 2, 'a new pitch gets its own buffer');
  } finally {
    clearKsCache();
    AudioContext.prototype.createBuffer = realBuffer;
  }
});

test('a recipe layer sweeps a bandpass, decays by a time constant and shapes a sine hill', () => {
  audioInit();
  const filters: BiquadFilterNode[] = [];
  const targets: number[] = [];
  const curves: Float32Array[] = [];
  const realFilter = AudioContext.prototype.createBiquadFilter;
  const realTarget = AudioParam.prototype.setTargetAtTime;
  const realCurve = AudioParam.prototype.setValueCurveAtTime;
  AudioContext.prototype.createBiquadFilter = function (this: AudioContext) {
    const filter = realFilter.call(this);
    filters.push(filter);
    return filter;
  };
  AudioParam.prototype.setTargetAtTime = function (this: AudioParam, value: number, time: number, tau: number) {
    targets.push(tau);
    return realTarget.call(this, value, time, tau);
  };
  AudioParam.prototype.setValueCurveAtTime = function (
    this: AudioParam,
    values: Float32Array,
    time: number,
    dur: number,
  ) {
    curves.push(values);
    return realCurve.call(this, values, time, dur);
  };
  try {
    const layers: Layer[] = [
      {
        type: 'noise',
        filter: { kind: 'bandpass', from: 5000, to: 700, q: 1.4 },
        gain: { peak: 0.9, attack: 0.002, decayTau: 0.07 },
        dur: 0.38,
      },
      {
        type: 'sine',
        pitch: { from: 146.8, to: 261.3 },
        gain: { peak: 0.45, shape: 'sin' },
        dur: 1.1,
      },
    ];
    playLayers(0, layers);
    const band = filters.find(f => f.type === 'bandpass');
    ok(band, 'the wind has a bandpass');
    near(band!.Q.value, 1.4, 1e-6, 'the bandpass keeps its Q');
    ok(targets.includes(0.07), 'the noise decays with the recipe time constant');
    ok(curves.length > 0, 'the sine hill is a value curve');
    const curve = curves[0]!;
    near(curve[32]!, 0.45, 0.01, 'the hill peaks at the layer gain');
    ok(curve[0]! < 0.01 && curve[curve.length - 1]! < 0.01, 'the hill starts and ends near silence');
  } finally {
    AudioContext.prototype.createBiquadFilter = realFilter;
    AudioParam.prototype.setTargetAtTime = realTarget;
    AudioParam.prototype.setValueCurveAtTime = realCurve;
  }
});

test('an FM layer puts a modulator beside its carrier, and a scatter keeps its seed', () => {
  audioInit();
  const oscillators: OscillatorNode[] = [];
  const realOscillator = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function (this: AudioContext) {
    const osc = realOscillator.call(this);
    oscillators.push(osc);
    return osc;
  };
  try {
    playLayers(0, [
      {
        type: 'fm',
        pitch: { from: 220 },
        gain: { peak: 0.1, attack: 0.01 },
        fm: { ratio: 0.5, amount: 18 },
        dur: 0.5,
      },
    ]);
    eq(oscillators.length, 2, 'a carrier and a modulator');
    near(oscillators[1]!.frequency.value, 110, 1e-6, 'the modulator runs at the ratio');
  } finally {
    AudioContext.prototype.createOscillator = realOscillator;
  }
  const grain = { count: 26, from: 0.08, to: 0.85, lenMin: 0.004, lenMax: 0.015, seed: 26 };
  eq(JSON.stringify(grainPoints(grain)), JSON.stringify(grainPoints(grain)), 'the same seed places the same grains');
  ok(JSON.stringify(grainPoints(grain)) !== JSON.stringify(grainPoints({ ...grain, seed: 27 })), 'a new seed moves');
});

test('sfx: a gap (ms) holds back the same sound, not another one; sfxLayers shares it', () => {
  audioInit();
  let now = 1e6;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now),
    made = vi.spyOn(AudioContext.prototype, 'createOscillator');
  const played: string[] = [];
  SFX['t.a'] = () => played.push('a');
  SFX['t.b'] = () => played.push('b');
  try {
    sfx('t.a', 100);
    now += 99;
    sfx('t.a', 100);
    sfx('t.b', 100);
    expect(played).toEqual(['a', 'b']);
    sfxLayers('t.a', 100, [{ type: 'sine', gain: { peak: 0.01 }, dur: 0.01 }]);
    expect(made, 'held back by the same gap').not.toHaveBeenCalled();
    now += 1;
    sfxLayers('t.a', 100, [{ type: 'sine', gain: { peak: 0.01 }, dur: 0.01 }]);
    expect(made).toHaveBeenCalledTimes(1);
    sfx('t.a', 100);
    expect(played, 'the layers count for the gap').toEqual(['a', 'b']);
    sfx('t.a');
    expect(played, 'no gap').toEqual(['a', 'b', 'a']);
  } finally {
    clock.mockRestore();
    made.mockRestore();
    delete SFX['t.a'];
    delete SFX['t.b'];
  }
});
test('sfx: before the first tap nothing plays and nothing throws', () => {
  audioInit();
  const ac = actx;
  const run = vi.fn();
  SFX['t.early'] = run;
  setActx(null);
  try {
    sfx('t.early');
    playLayers(0, [{ type: 'sine', gain: { peak: 0.01 }, dur: 0.01 }]);
    playHeldLayers(0, [{ type: 'sine', gain: { peak: 0.01 }, dur: 0.01 }])();
    eq(audioNow(), 0);
    expect(run).not.toHaveBeenCalled();
  } finally {
    setActx(ac);
    delete SFX['t.early'];
  }
});
test('volumes: setVolumes reaches both buses at once; the pause duck stays on top of it', () => {
  audioInit();
  const target = vi.spyOn(musicState.bus!.gain, 'setTargetAtTime'),
    full = 0.32,
    keep = bgmVolume;
  try {
    setVolumes(1, 0.6);
    near(sfxMaster!.gain.value, full, 1e-6);
    setVolumes(0.5, 0.25);
    near(sfxMaster!.gain.value, full / 2, 1e-6);
    near(target.mock.lastCall![0], 0.2 * 0.25, 1e-9);
    musicVolume(0.5);
    near(target.mock.lastCall![0], 0.2 * 0.25 * 0.5, 1e-9, 'quieter while paused');
    setVolumes(0, 0.5);
    eq(sfxMaster!.gain.value, 0);
    near(target.mock.lastCall![0], 0.2 * 0.5 * 0.5, 1e-9, 'the duck stays until it is changed');
  } finally {
    musicVolume(1);
    setVolumes(1, keep);
    target.mockRestore();
  }
});
test('music: a song asked for before the audio starts plays once it does; stopMusic drops it', () => {
  audioInit();
  const { bus, layers, timer, room } = musicState;
  MUSIC_STYLES.early = { bpm: 80, root: 40, scale: 'minor', prog: [0], padWave: 'sine', padCut: 800 };
  const start = () => {
    musicInit();
    clearInterval(musicState.timer!);
  };
  try {
    stopMusic();
    musicState.bus = null;
    setMusic('early');
    eq(musicState.name, null, 'nothing to play it on yet');
    start();
    eq(musicState.name, 'early');
    stopMusic();
    eq(musicState.name, null);
    musicState.bus = null;
    setMusic('early');
    stopMusic();
    start();
    eq(musicState.name, null, 'asked for, then stopped');
  } finally {
    Object.assign(musicState, { bus, layers, timer, room, want: null, name: null, st: null });
    delete MUSIC_STYLES.early;
  }
});
test('unlockAudio: every kind of input tries again until the audio runs, then no more', () => {
  audioInit();
  let state = 'suspended';
  const spy = vi.spyOn(BaseAudioContext.prototype, 'state', 'get').mockImplementation(() => state as AudioContextState),
    resume = vi.spyOn(AudioContext.prototype, 'resume').mockResolvedValue(undefined),
    tap = (type: string) => document.dispatchEvent(new Event(type));
  try {
    unlockAudio();
    tap('pointerdown');
    tap('touchend');
    expect(resume).toHaveBeenCalledTimes(2);
    state = 'running';
    tap('click');
    state = 'suspended';
    tap('pointerdown');
    expect(resume, 'it stopped listening').toHaveBeenCalledTimes(2);
  } finally {
    spy.mockRestore();
    resume.mockRestore();
  }
});
test('a held sound goes on until its stop runs, every layer of it', () => {
  audioInit();
  const stops = [
    vi.spyOn(OscillatorNode.prototype, 'stop'),
    vi.spyOn(AudioBufferSourceNode.prototype, 'stop'),
    vi.spyOn(AudioScheduledSourceNode.prototype, 'stop'),
  ];
  const count = () => stops.reduce((n, s) => n + s.mock.calls.length, 0);
  try {
    const stop = playHeldLayers(0, [
      { type: 'triangle', pitch: { from: 110, to: 220 }, gain: { peak: 0.01 }, dur: 0.1 },
      { type: 'noise', filter: { kind: 'bandpass', from: 900 }, gain: { peak: 0.01 }, dur: 0.1 },
    ]);
    eq(count(), 0, 'no end is set');
    stop();
    eq(count(), 2);
  } finally {
    stops.forEach(s => s.mockRestore());
  }
});

test('a cached string keeps a buffer for each cutoff, so a dull note does not come back bright', () => {
  audioInit();
  clearKsCache();
  // how much the wave jumps from one sample to the next: the brighter, the more
  const edge = (buf: AudioBuffer): number => {
    const d = buf.getChannelData(0).subarray(5000, 10000);
    let jumps = 0,
      level = 0;
    for (let i = 1; i < d.length; i++) {
      jumps += Math.abs(d[i]! - d[i - 1]!);
      level += Math.abs(d[i]!);
    }
    return jumps / level;
  };
  try {
    const dull = ksBuffer(actx!, 220, 400),
      bright = ksBuffer(actx!, 220, 8000);
    ok(edge(bright) > edge(dull) * 1.5, `bright ${edge(bright)}, dull ${edge(dull)}`);
    eq(ksBuffer(actx!, 220, 400), dull, 'each is made once');
    eq(ksBuffer(actx!, 220), ksBuffer(actx!, 220, 4000), 'no cutoff is the default one');
  } finally {
    clearKsCache();
  }
});
test('a room asked for, changed or removed while the music plays takes the music with it', () => {
  audioInit();
  const bus = musicState.bus!,
    room = { seconds: 0.1, decay: 2, damping: 3000, wet: 0.3, musicSend: 0.2 },
    links = new Set<AudioNode>(),
    connect = bus.connect.bind(bus) as (to: AudioNode) => AudioNode,
    disconnect = bus.disconnect.bind(bus) as () => void;
  // follow what the bus is joined to
  bus.connect = ((to: AudioNode) => (links.add(to), connect(to))) as typeof bus.connect;
  bus.disconnect = (() => (links.clear(), disconnect())) as typeof bus.disconnect;
  try {
    setRoom(room);
    ok(mixOut, 'the room is there');
    expect([...links]).toEqual([mixOut, musicState.room]);
    near(musicState.room!.gain.value, 0.2, 1e-6);
    const before = musicState.room;
    setRoom({ ...room, musicSend: 0.5 });
    expect([...links], 'the old send is gone').toEqual([mixOut, musicState.room]);
    ok(musicState.room !== before);
    near(musicState.room!.gain.value, 0.5, 1e-6);
    // a song that names its own send keeps it in the new room
    musicState.st = { bpm: 80, root: 40, scale: 'minor', prog: [0], padWave: 'sine', padCut: 800, send: 0.9 };
    setRoom(room);
    near(musicState.room!.gain.value, 0.9, 1e-6);
    setRoom(null);
    expect([...links]).toEqual([actx!.destination]);
    eq(musicState.room, null);
  } finally {
    musicState.st = null;
    setRoom(null);
    Reflect.deleteProperty(bus, 'connect');
    Reflect.deleteProperty(bus, 'disconnect');
  }
});
