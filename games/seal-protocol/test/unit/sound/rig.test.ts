// The parts of the sound on a mixer that only writes down what it is asked to play.
import { describe, expect, it } from 'vitest';
import type { KindId } from '../../../src/data/ids.ts';
import { createFoe, createStage } from '../../../src/dev/soundStage.ts';
import { createRig, createSound } from '../../../src/sound/index.ts';
import { CEILING, limitCurve } from '../../../src/sound/mixer.ts';
import type { Mixer, Spot } from '../../../src/sound/mixer.ts';
import type { SoundName } from '../../../src/sound/names.ts';

function setUp(kind: KindId) {
  let time = 0;
  const played: { name: SoundName; t: number; s: Spot }[] = [];
  const loops = new Map<SoundName, number>();
  const play: Mixer['play'] = (name, s = {}) => void played.push({ name, t: time, s });
  const mix: Mixer = {
    ac: null as unknown as BaseAudioContext, // the parts never touch it
    now: () => time,
    play,
    playApart: (_gap, name, s) => play(name, s),
    loop: name => ({ set: gain => void loops.set(name, gain) }),
    echo: () => {},
    dull: () => {},
    fade: () => {},
    hush: () => {},
    volume: () => {},
    hold: () => {},
    voices: () => 0,
  };
  const g = createStage(kind);
  const rig = createRig(mix);
  const run = (seconds: number, each: (t: number) => void = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      time += 1 / 60;
      g.t = time;
      each(time);
      rig.update(g, 1 / 60);
    }
  };
  const names = () => played.map(p => p.name);
  return { g, rig, run, played, names, loops };
}

describe('the anomalies', () => {
  it('mikaeri is heard moving and falls silent in the frame it is seen', () => {
    const { g, run, loops } = setUp('mikaeri');
    g.anomaly.state = 'hunt';
    const creep = () => (g.anomaly.z += 3 / 60);
    run(1, creep);
    expect(loops.get('mikaeriMove')).toBeGreaterThan(0.5);
    g.anomaly.charge = 1;
    run(1 / 60, creep);
    expect(loops.get('mikaeriMove')).toBe(0);
  });
  it('yobigoe calls more often when it hunts, and answers when it has heard', () => {
    const { g, run, names } = setUp('yobigoe');
    g.anomaly.state = 'roam';
    run(30);
    const roaming = names().filter(n => n === 'yobigoeCall').length;
    g.anomaly.charge = 1;
    g.anomaly.state = 'hunt';
    run(30);
    expect(names().filter(n => n === 'yobigoeHunt').length).toBeGreaterThan(roaming * 2);
    expect(names().filter(n => n === 'yobigoeHear')).toHaveLength(1);
  });
  it('hikui grows louder with the light it has eaten', () => {
    const { g, run, loops } = setUp('hikui');
    g.anomaly.state = 'roam';
    run(0.1);
    const hungry = loops.get('hikuiHum') ?? 0;
    g.anomaly.charge = 1;
    run(0.1);
    expect(loops.get('hikuiHum')).toBeGreaterThan(hungry * 1.5);
  });
  it('a binding that runs out warns faster and faster', () => {
    const { g, run, played } = setUp('hikui');
    Object.assign(g.anomaly, { state: 'bound', bind: 100 });
    run(8, () => (g.anomaly.bind -= 100 / 8 / 60));
    const warned = played.filter(p => p.name === 'bindWarn').map(p => p.t);
    expect(warned.length).toBeGreaterThan(3);
    expect(warned[0]).toBeGreaterThan(5);
    expect(warned[warned.length - 1] - warned[warned.length - 2]).toBeLessThan(warned[1] - warned[0]);
  });
});

describe('the opening', () => {
  it('is told in the voice of each kind, and the theme is silent while it lasts', () => {
    for (const [kind, name, theme] of [
      ['mikaeri', 'mikaeriOpen', 'mikaeriMove'],
      ['yobigoe', 'yobigoeOpen', 'yobigoeBreath'],
      ['hikui', 'hikuiOpen', 'hikuiHum'],
    ] as const) {
      const { g, rig, run, names, loops } = setUp(kind);
      g.anomaly.state = 'hunt';
      Object.assign(g.anomaly, { open: 1 });
      rig.on({ type: 'anomaly', what: 'open' }, g);
      run(0.5, () => (g.anomaly.z += 0.05));
      expect(names()).toContain(name);
      expect(loops.get(theme)).toBe(0);
    }
  });
  it('a round goes in to the core only while it is open or bound', () => {
    const { g, rig, played, names } = setUp('hikui');
    const shoot = () => rig.on({ type: 'shot', ammo: 'salt', from: g.p, to: g.anomaly, hit: 'anomaly' }, g);
    const hits = () => names().filter(n => n === 'hitTurned' || n === 'hitCore');
    g.anomaly.state = 'hunt';
    shoot();
    Object.assign(g.anomaly, { open: 0.4 });
    shoot();
    Object.assign(g.anomaly, { open: 0, state: 'bound', bind: 100 });
    shoot();
    expect(hits()).toEqual(['hitTurned', 'hitCore', 'hitCore']);
    const cores = played.filter(p => p.name === 'hitCore');
    expect(cores[1].s.rate).toBeGreaterThan(cores[0].s.rate ?? 9);
  });
});

describe('the player', () => {
  it('reloads in three sounds, in order, and a broken reload leaves the rest out', () => {
    const { g, rig, run, names } = setUp('mikaeri');
    const reload = (seconds: number) => {
      Object.assign(g.p, { doing: 'reload', doT: 0, doFor: 1.9 });
      rig.on({ type: 'reload', phase: 'start', ammo: 'ball' }, g);
      run(seconds, () => (g.p.doT += 1 / 60));
      g.p.doing = 'none';
    };
    const heard = () => names().filter(n => n === 'magOut' || n === 'magIn' || n === 'charge');
    reload(1.9);
    expect(heard()).toEqual(['magOut', 'magIn', 'charge']);
    reload(0.5);
    run(2);
    expect(heard()).toEqual(['magOut', 'magIn', 'charge', 'magOut']);
  });
  it('steps on what the room is floored with', () => {
    const { g, rig, names } = setUp('mikaeri');
    rig.on({ type: 'step', at: { x: 0, y: 0, z: 0 }, loud: 5 }, g);
    Object.assign(g.p, { x: 30, z: 0 });
    rig.on({ type: 'step', at: { x: 30, y: 0, z: 0 }, loud: 5 }, g);
    expect(names()).toEqual(['stepResin', 'stepGym']);
  });
});

describe('the rites', () => {
  it('the place answers the bell with more layers, louder and longer, the nearer it is', () => {
    const { g, rig, played } = setUp('mikaeri');
    const answers = [0, 0.5, 1].map(answer => {
      played.length = 0;
      rig.on({ type: 'bell', answer }, g);
      return played.filter(p => p.name.startsWith('answer'));
    });
    expect(answers.map(a => a.length)).toEqual([1, 2, 3]);
    expect(answers[2][0].s.gain).toBeGreaterThan((answers[1][0].s.gain ?? 0) * 1.3);
    expect(answers[2][0].s.long).toBeGreaterThan((answers[0][0].s.long ?? 0) * 5);
  });
  it('a chant that is broken off falls apart; a whole one does not', () => {
    const { g, rig, names } = setUp('mikaeri');
    g.altar = { x: 0, y: 0, z: 0, place: 'stage', chant: 5, candles: false };
    rig.on({ type: 'chant', on: true }, g);
    rig.on({ type: 'chant', on: false }, g);
    expect(names().filter(n => n === 'chantBreak')).toHaveLength(1);
    g.altar.chant = 12;
    rig.on({ type: 'chant', on: false }, g);
    expect(names().filter(n => n === 'chantBreak')).toHaveLength(1);
  });
});

describe('the candles', () => {
  it('are heard at the altar', () => {
    const { g, rig, played } = setUp('mikaeri');
    g.altar = { x: 4, y: 0, z: 0, place: 'stage', chant: 0, candles: false };
    rig.on({ type: 'candles', on: true }, g);
    rig.on({ type: 'candles', on: false }, g);
    expect(played.map(p => p.name)).toEqual(['candleLit', 'candleOut']);
    expect(played[0].s.heard?.x).toBeCloseTo(4);
  });
});

describe('the music', () => {
  const DRUMS: SoundName[] = ['taiko', 'rim', 'shime'];
  it('has no drums while searching, and has them in a chase', () => {
    const { g, run, names } = setUp('mikaeri');
    run(60);
    expect(names().filter(n => DRUMS.includes(n))).toHaveLength(0);
    g.anomaly.state = 'hunt';
    run(4);
    expect(names().filter(n => DRUMS.includes(n)).length).toBeGreaterThan(10);
  });
  it('is quiet for a while after the sealing, then drives the way out', () => {
    const { g, rig, run, names } = setUp('mikaeri');
    rig.on({ type: 'anomaly', what: 'sealed' }, g);
    g.anomaly.state = 'sealed';
    g.stage = 'leave';
    run(8);
    expect(names()).toContain('koto');
    expect(names().filter(n => DRUMS.includes(n))).toHaveLength(0);
    run(4);
    expect(names().filter(n => DRUMS.includes(n)).length).toBeGreaterThan(10);
  });
  it('is handed over whole on the last page, and nothing else is played there', () => {
    const { g, rig, run, names } = setUp('mikaeri');
    g.foes.push(createFoe(1, 'shade', 1, 1));
    g.stage = 'out';
    rig.on({ type: 'stage', stage: 'out' }, g);
    const count = names().length;
    expect(count).toBeGreaterThan(15);
    run(5);
    expect(names()).toHaveLength(count);
  });
});

describe('the way out', () => {
  it('bends what is too loud and never lets the ceiling through', () => {
    const curve = limitCurve();
    expect(Math.max(...curve)).toBeLessThanOrEqual(CEILING);
    expect(20 * Math.log10(CEILING)).toBeLessThan(-1);
    for (let i = 1; i < curve.length; i++) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
  });
  it('without Web Audio the sound is silent and harmless', () => {
    const sound = createSound();
    const g = createStage('mikaeri');
    sound.start();
    sound.setVolume(0.5);
    sound.update(g, 1 / 60);
    sound.on({ type: 'dry' }, g);
    sound.screen('bookOpen');
    sound.hold(true);
  });
});
