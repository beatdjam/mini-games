import { expect, test } from 'vitest';
import {
  ELEMENT_VOICES,
  SFX_ACCENT,
  SFX_FALL_TONE,
  SFX_LAYERS,
  SFX_UI,
  SOUND_ROOM,
  SOUND_WET,
  strongHit,
} from '../../src/data/sfx.ts';

// The rebuilt sounds keep the recipe's numbers: layer count, frequencies, time constants, levels and wet.
test('the sword keeps the recipe wind, fixed metal partials, body and blade weight', () => {
  const sword = SFX_LAYERS['gl.hitSword'];
  expect(sword).toHaveLength(4);
  const wind = sword[0]!;
  expect(wind.type).toBe('noise');
  expect(wind.filter).toEqual({ kind: 'bandpass', from: 4500, to: 800, q: 1.4 });
  expect(wind.gain).toMatchObject({ peak: 0.9, decayTau: 0.06 });
  const metal = sword[1]!;
  expect(metal.type).toBe('triangle');
  expect(metal.partials?.map(p => p.from)).toEqual([2630, 3910, 5270]);
  expect(metal.partials?.map(p => p.to)).toEqual([undefined, undefined, undefined]);
  expect(metal.partials?.map(p => p.gain)).toEqual([0.16, 0.1, 0.06]);
  expect(metal.partials?.map(p => p.decayTau)).toEqual([0.03, 0.02, 0.015]);
  const body = sword[2]!;
  expect(body.type).toBe('sine');
  expect(body.pitch?.from).toBe(150);
  expect(body.gain).toMatchObject({ peak: 0.45, decayTau: 0.035 });
  const blade = sword[3]!;
  expect(blade.type).toBe('noise');
  expect(blade.filter).toEqual({ kind: 'lowpass', from: 700 });
  expect(blade.gain).toMatchObject({ peak: 0.25, decayTau: 0.04 });
  for (const layer of sword) {
    expect(layer.dur).toBe(0.35);
    expect(layer.reverb).toBe(SOUND_WET.sword);
  }
  expect(SOUND_WET.sword).toBe(0.18);
});

test('the arrow keeps the recipe wind, wood knock and high tick', () => {
  const arrow = SFX_LAYERS['gl.hitArrow'];
  expect(arrow).toHaveLength(3);
  expect(arrow[0]!.filter).toEqual({ kind: 'bandpass', from: 3000, to: 900 });
  expect(arrow[0]!.gain).toMatchObject({ peak: 0.7, decayTau: 0.05 });
  expect(arrow[1]!.pitch?.from).toBe(180);
  expect(arrow[1]!.start).toBe(0.13);
  expect(arrow[1]!.gain).toMatchObject({ peak: 0.5, decayTau: 0.03 });
  expect(arrow[2]!.filter).toEqual({ kind: 'highpass', from: 3000 });
  expect(arrow[2]!.gain.peak).toBe(0.2);
});

test('the element keeps the recipe swell, scatter, pad, sparkles and body', () => {
  const fire = SFX_LAYERS['gl.hitFire'];
  expect(fire).toHaveLength(5);
  const swell = fire[0]!;
  expect(swell.type).toBe('noise');
  expect(swell.filter).toEqual({ kind: 'lowpass', from: 900 });
  expect(swell.gain).toMatchObject({ peak: 0.95, attack: 0.18, decayAt: 0.45, decayTau: 0.3 });
  const crackle = fire[1]!;
  expect(crackle.type).toBe('grain');
  expect(crackle.filter).toEqual({ kind: 'highpass', from: 1500 });
  expect(crackle.grain).toMatchObject({ count: 26, from: 0.08, to: 0.85, lenMin: 0.004, lenMax: 0.015 });
  const padChord = fire[2]!;
  expect(padChord.type).toBe('sine');
  expect(padChord.pitch).toBeUndefined();
  expect(padChord.partials?.map(p => p.from)).toEqual([
    expect.closeTo(146.83, 1),
    expect.closeTo(174.61, 1),
    expect.closeTo(220, 1),
  ]);
  expect(padChord.partials?.map(p => p.gain)).toEqual([1 / 3, 1 / 3, 1 / 3]);
  expect(padChord.gain).toMatchObject({ peak: 0.2, attack: 0.25 });
  const sparkle = fire[3]!;
  expect(sparkle.partials?.map(p => p.from)).toEqual([587, 880, 1175]);
  expect(sparkle.partials?.map(p => p.at)).toEqual([0.65, 0.76, 0.88]);
  expect(sparkle.partials?.map(p => p.gain)).toEqual([0.1, 0.1, 0.1]);
  expect(sparkle.partials?.map(p => p.decayTau)).toEqual([0.05, 0.05, 0.05]);
  const low = fire[4]!;
  expect(low.pitch?.from).toBe(73.4);
  expect(low.start).toBe(0.08);
  expect(low.gain).toMatchObject({ peak: 0.5, decayTau: 0.35 });
  for (const layer of fire) {
    expect(layer.dur).toBe(1.1);
    expect(layer.reverb).toBe(SOUND_WET.element);
  }
  expect(SOUND_WET.element).toBe(0.3);
  // the other elements change the swell, the pad chord and the sparkles; water also swaps the crackles for drops
  for (const element of ['water', 'wind', 'earth', 'light'] as const) {
    const layers =
      SFX_LAYERS[
        element === 'water'
          ? 'gl.hitWater'
          : element === 'wind'
            ? 'gl.hitWind'
            : element === 'earth'
              ? 'gl.hitEarth'
              : 'gl.hitLight'
      ];
    const voice = ELEMENT_VOICES[element];
    expect(layers, element).toHaveLength(5);
    expect(layers[0]!.filter?.from, element).toBe(voice.noise === 'bandpass' ? voice.lowpass / 2 : voice.lowpass);
    expect(
      layers[2]!.partials?.map(p => p.from),
      element,
    ).toEqual([...voice.pad]);
    expect(layers[2]!.pitch, element).toBeUndefined();
    if (voice.sparkle)
      expect(
        layers[3]!.partials?.map(p => p.from),
        element,
      ).toEqual([...voice.sparkle]);
    else expect(layers[3]!.pitch?.from, element).toBe(55);
  }
  expect(SFX_LAYERS['gl.hitWater'][1]!.partials).toHaveLength(3);
  expect(SFX_LAYERS['gl.hitWater'][1]!.partials?.[0]).toMatchObject({ from: 1200, to: 500, decayTau: 0.06 });
  expect(SFX_LAYERS['gl.hitEarth'][0]!.dur).toBe(0.8);
  expect(SFX_LAYERS['gl.hitEarth'][3]!.gain.peak).toBe(0.6);
  expect(SFX_LAYERS['gl.hitLight'][0]!.reverb).toBe(0.4);
  expect(SFX_LAYERS['gl.hitLight'][3]!.partials?.[0]!.decayTau).toBe(0.16);
});

test('the sword and every element keep their tones still and far under the noise', () => {
  const tables = [
    SFX_LAYERS['gl.hitSword'],
    SFX_LAYERS['gl.hitFire'],
    SFX_LAYERS['gl.hitWater'],
    SFX_LAYERS['gl.hitWind'],
    SFX_LAYERS['gl.hitEarth'],
    SFX_LAYERS['gl.hitLight'],
  ];
  for (const layers of tables) {
    // a pure tone keeps its pitch; the motion is left to the noise's filter
    for (const layer of layers) {
      if (layer.pitch?.to !== undefined) expect(layer.pitch.to, layer.type).toBe(layer.pitch.from);
    }
    const noisePeak = Math.max(...layers.filter(layer => layer.type === 'noise').map(layer => layer.gain.peak));
    const tonePeaks = layers
      .filter(layer => layer.type === 'sine' || layer.type === 'triangle')
      .map(layer => {
        const tones: number[] = [];
        if (layer.pitch) tones.push(layer.pitch.from);
        for (const partial of layer.partials ?? []) tones.push(partial.from);
        // the low body and the core are under 200 Hz: the tone that made the laser sound lives above it
        if (!tones.some(hz => hz >= 200)) return 0;
        const partialPeak = Math.max(...(layer.partials ?? [{ gain: 1 }]).map(partial => partial.gain));
        return layer.gain.peak * partialPeak;
      });
    expect(Math.max(...tonePeaks)).toBeLessThanOrEqual(noisePeak / 3);
  }
});

test('the falls keep only the short, quiet descent the recipe allows', () => {
  for (const name of ['gl.enemyDown', 'gl.allyDown'] as const) {
    const descents = SFX_LAYERS[name].filter(layer => layer.pitch?.to !== undefined);
    expect(descents, name).toHaveLength(1);
    const descent = descents[0]!;
    expect(descent.gain.peak, name).toBeLessThanOrEqual(SFX_FALL_TONE.peak);
    expect(descent.dur, name).toBeLessThanOrEqual(SFX_FALL_TONE.sec);
    expect(descent.pitch!.to!, name).toBeLessThan(descent.pitch!.from);
  }
});

test('the other sweeps hold their pitch still', () => {
  // v2 leaves only these moves: the row slide, the held cast rise, water's drops and the fall's descent.
  const allowed = new Set(['gl.rowMove', 'gl.cast', 'gl.hitWater', 'gl.enemyDown', 'gl.allyDown']);
  for (const [name, layers] of Object.entries(SFX_LAYERS)) {
    if (allowed.has(name)) continue;
    for (const layer of layers) {
      expect(layer.pitch?.to, name).toBeUndefined();
      for (const partial of layer.partials ?? []) expect(partial.to, name).toBeUndefined();
    }
  }
});

test('every table with noise keeps its tones at or under a third of it', () => {
  for (const [name, layers] of Object.entries(SFX_LAYERS)) {
    const noisePeak = Math.max(0, ...layers.filter(layer => layer.type === 'noise').map(layer => layer.gain.peak));
    // the UI, the jingles, recovery and the taunt carry no noise, so there is no noise to hide a tone under
    if (noisePeak === 0) continue;
    const tonePeak = Math.max(
      0,
      ...layers
        .filter(layer => layer.type === 'sine' || layer.type === 'triangle')
        .map(layer => {
          const tones: number[] = [];
          if (layer.pitch) tones.push(layer.pitch.from);
          for (const partial of layer.partials ?? []) tones.push(partial.from);
          // the low body and the core are under 200 Hz: the tone that made the laser sound lives above it
          if (!tones.some(hz => hz >= 200)) return 0;
          const partialPeak = Math.max(...(layer.partials ?? [{ gain: 1 }]).map(partial => partial.gain));
          return layer.gain.peak * partialPeak;
        }),
    );
    expect(tonePeak, name).toBeLessThanOrEqual(noisePeak / 3);
  }
});

test('the screen sounds keep the recipe tones and their peaks inside 0.10..0.15', () => {
  expect(SFX_UI.button.hz).toBe(660);
  expect(SFX_UI.tab.hz).toBe(520);
  expect(SFX_UI.chip.hz).toBe(780);
  expect(SFX_UI.row).toMatchObject({ from: 520, to: 780, dur: 0.07 });
  expect(SFX_UI.disabled).toMatchObject({ hz: 180, lowpass: 900 });
  for (const name of ['gl.button', 'gl.tab', 'gl.chip', 'gl.rowMove', 'gl.disabled'] as const) {
    for (const layer of SFX_LAYERS[name]) {
      expect(layer.gain.peak, name).toBeGreaterThanOrEqual(0.1);
      expect(layer.gain.peak, name).toBeLessThanOrEqual(0.15);
    }
  }
});

test('the composed sounds point at the source table instead of copying its values', () => {
  const sword = SFX_LAYERS['gl.hitSword'];
  const arrow = SFX_LAYERS['gl.hitArrow'];
  const fire = SFX_LAYERS['gl.hitFire'];
  // heavy blow keeps the sword's own layers and only stretches the metal's decay
  expect(SFX_LAYERS['gl.heavyBlow']).toHaveLength(sword.length + 1);
  expect(SFX_LAYERS['gl.heavyBlow'][0]).toBe(sword[0]);
  expect(SFX_LAYERS['gl.heavyBlow'][1]!.partials?.map(p => p.decayTau)).toEqual([0.2, 0.2, 0.2]);
  expect(SFX_LAYERS['gl.heavyBlow'][2]).toBe(sword[2]);
  expect(SFX_LAYERS['gl.heavyBlow'][3]).toBe(sword[3]);
  expect(SFX_LAYERS['gl.heavyBlow'][4]!.pitch?.from).toBe(80);
  // assault arrives with the sword's core
  expect(SFX_LAYERS['gl.assault'][1]!.pitch?.from).toBe(sword[2]!.pitch?.from);
  expect(SFX_LAYERS['gl.assault'][1]!.start).toBe(0.28);
  // the aim, the two shots and the slow arrow are the arrow table at other starts and levels
  expect(SFX_LAYERS['gl.aimedShot'][1]!.filter?.from).toBe(arrow[0]!.filter?.from);
  expect(SFX_LAYERS['gl.aimedShot'][1]!.start).toBe(0.25);
  expect(SFX_LAYERS['gl.doubleShot'][0]!.gain.peak).toBeCloseTo(arrow[0]!.gain.peak * 0.8);
  expect(SFX_LAYERS['gl.doubleShot'][3]!.start).toBe(0.11);
  expect(SFX_LAYERS['gl.doubleShot'][6]!.start).toBe(0.22);
  expect(SFX_LAYERS['gl.interruptShot']).toHaveLength(1);
  expect(SFX_LAYERS['gl.interruptShot'][0]).toBe(arrow[0]);
  expect(SFX_LAYERS['gl.slowArrow'][0]).toBe(arrow[0]);
  expect(SFX_LAYERS['gl.slowArrow'][3]!.pitch?.from).toBe(140);
  // the area attack is the fire table three times over, longer and louder
  expect(SFX_LAYERS['gl.aoe']).toHaveLength(fire.length * 3);
  expect(SFX_LAYERS['gl.aoe'][0]!.dur).toBeCloseTo(fire[0]!.dur * 1.8);
  expect(SFX_LAYERS['gl.aoe'][0]!.gain.peak).toBeCloseTo(fire[0]!.gain.peak * 1.3);
  expect(SFX_LAYERS['gl.aoe'][fire.length]!.start).toBe(0.05);
  // the wipe is the defeat, lower and slower, then the lantern's last tick
  const lose = SFX_LAYERS['gl.lose'];
  expect(SFX_LAYERS['gl.wipe'][0]!.pitch?.from).toBeCloseTo(lose[0]!.pitch!.from * 0.5);
  expect(SFX_LAYERS['gl.wipe'][0]!.dur).toBeCloseTo(lose[0]!.dur * 1.4);
  expect(SFX_LAYERS['gl.wipe'][SFX_LAYERS['gl.wipe'].length - 1]!.filter).toEqual({ kind: 'highpass', from: 2000 });
});

test('the weak-point and critical boost adds the recipe low layer to the source table', () => {
  const sword = SFX_LAYERS['gl.hitSword'];
  const boosted = strongHit(sword);
  expect(boosted).toHaveLength(sword.length + 1);
  for (let i = 0; i < sword.length; i++) {
    expect(boosted[i]!.gain.peak).toBeCloseTo(sword[i]!.gain.peak * SFX_ACCENT.peakMul);
    expect(boosted[i]!.dur).toBeCloseTo(sword[i]!.dur * SFX_ACCENT.durMul);
  }
  expect(boosted[boosted.length - 1]).toMatchObject({
    type: 'sine',
    pitch: { from: 90 },
    gain: { peak: 0.35, decayTau: 0.08 },
  });
  expect(SFX_LAYERS['gl.strong']).toEqual(boosted);
  expect(SFX_LAYERS['gl.crit']).toEqual(boosted);
});

test('the jingles keep the recipe bells, pad and reverb', () => {
  const win = SFX_LAYERS['gl.win'];
  expect(win).toHaveLength(4);
  expect(win.slice(0, 3).map(layer => layer.pitch?.from)).toEqual([
    expect.closeTo(587.33, 1),
    expect.closeTo(698.46, 1),
    expect.closeTo(880, 1),
  ]);
  expect(win.slice(0, 3).map(layer => layer.start)).toEqual([0, 0.09, 0.18]);
  expect(win.slice(0, 3).map(layer => layer.gain.peak)).toEqual([0.3, 0.3, 0.34]);
  expect(win[3]!.gain).toMatchObject({ peak: 0.15 });
  for (const layer of win) expect(layer.reverb).toBe(SOUND_WET.win);
  expect(SFX_LAYERS['gl.conquest']).toHaveLength(8);
  expect(SFX_LAYERS['gl.conquest'][SFX_LAYERS['gl.conquest'].length - 1]!.pitch?.from).toBeCloseTo(73.42, 1);
});

test('the rest of the recipe keeps its layer counts and key values', () => {
  // a hit that found nothing has no pitch and no impact
  expect(SFX_LAYERS['gl.miss'][0]).toMatchObject({
    type: 'noise',
    filter: { kind: 'bandpass', from: 2400, to: 500 },
    gain: { peak: 0.35 },
  });
  expect(SFX_LAYERS['gl.miss']).toHaveLength(1);
  // the two falls keep the noise thud and only a short, quiet descent; the low skills and the guard
  expect(SFX_LAYERS['gl.enemyDown'][0]!.pitch).toMatchObject({ from: 320, to: 70 });
  expect(SFX_LAYERS['gl.enemyDown'][0]!.gain).toMatchObject({ peak: 0.09, decayTau: 0.08 });
  expect(SFX_LAYERS['gl.enemyDown'][0]!.dur).toBe(SFX_FALL_TONE.sec);
  expect(SFX_LAYERS['gl.enemyDown']).toHaveLength(3);
  expect(SFX_LAYERS['gl.allyDown'][0]!.pitch).toMatchObject({ from: 240, to: 55 });
  expect(SFX_LAYERS['gl.allyDown'][0]!.gain).toMatchObject({ peak: 0.05, decayTau: 0.11 });
  expect(SFX_LAYERS['gl.allyDown'][0]!.dur).toBe(SFX_FALL_TONE.sec);
  expect(SFX_LAYERS['gl.allyDown'][0]!.reverb).toBe(SOUND_WET.downAlly);
  expect(SFX_LAYERS['gl.trip']).toHaveLength(2);
  expect(SFX_LAYERS['gl.trip'][1]!.start).toBe(0.18);
  expect(SFX_LAYERS['gl.taunt']).toHaveLength(2);
  expect(SFX_LAYERS['gl.taunt'][1]!.start).toBe(0.14);
  expect(SFX_LAYERS['gl.taunt'][0]!.pitch?.from).toBeCloseTo(466.16, 1);
  expect(SFX_LAYERS['gl.coverFront']).toHaveLength(2);
  expect(SFX_LAYERS['gl.coverFront'][1]!.gain.peak).toBe(0.09);
  expect(SFX_LAYERS['gl.guard'][0]!.fm).toMatchObject({ ratio: 2.0 });
  expect(SFX_LAYERS['gl.guard'][0]!.pitch?.from).toBe(392);
  // two-note recovery, the prayer's pad and bell, and the purified chord swell and sparkles with no noise
  expect(SFX_LAYERS['gl.heal']).toHaveLength(2);
  expect(SFX_LAYERS['gl.heal'][0]!.pitch?.from).toBeCloseTo(587.33, 1);
  expect(SFX_LAYERS['gl.heal'][1]!.pitch?.from).toBeCloseTo(880, 1);
  expect(SFX_LAYERS['gl.prayer'][0]!.partials).toHaveLength(4);
  expect(SFX_LAYERS['gl.prayer'][1]!.start).toBe(0.3);
  expect(SFX_LAYERS['gl.purify']).toHaveLength(2);
  expect(SFX_LAYERS['gl.purify'].some(layer => layer.type === 'noise')).toBe(false);
  expect(SFX_LAYERS['gl.purify'][0]!.partials?.map(p => p.from)).toEqual([
    expect.closeTo(587.33, 1),
    expect.closeTo(698.46, 1),
    expect.closeTo(880, 1),
  ]);
  expect(SFX_LAYERS['gl.purify'][1]!.partials?.map(p => p.from)).toEqual([1568, 2093]);
  expect(SFX_LAYERS['gl.purify'][1]!.partials?.map(p => p.gain)).toEqual([0.08, 0.08]);
  expect(SFX_LAYERS['gl.purify'][1]!.partials?.map(p => p.at)).toEqual([0.3, 0.42]);
  // the held cast, the wingbeat and the landing
  expect(SFX_LAYERS['gl.cast']).toHaveLength(2);
  expect(SFX_LAYERS['gl.cast'][0]!.pitch).toMatchObject({ from: 110, to: 220, sweep: 0.5 });
  expect(SFX_LAYERS['gl.takeoff'][0]!.tremolo).toEqual({ hz: 12.5, depth: 0.6 });
  expect(SFX_LAYERS['gl.takeoff'][0]!.filter).toMatchObject({ from: 600, to: 1800 });
  expect(SFX_LAYERS['gl.land'][0]!.filter).toMatchObject({ from: 1800, to: 600 });
  expect(SFX_LAYERS['gl.castStop']).toHaveLength(2);
  expect(SFX_LAYERS['gl.castStop'][0]).toMatchObject({ type: 'noise', gain: { peak: 0.2 } });
  expect(SFX_LAYERS['gl.castStop'][1]!.pitch).toEqual({ from: 300 });
  // the time-up pair, the defeat, and the reward and dive sounds
  expect(SFX_LAYERS['gl.timeout']).toHaveLength(4);
  expect(SFX_LAYERS['gl.timeout'].slice(0, 3).map(layer => layer.start)).toEqual([0, 0.18, 0.36]);
  expect(SFX_LAYERS['gl.lose']).toHaveLength(2);
  expect(SFX_LAYERS['gl.lose'][0]!.pitch?.from).toBeCloseTo(110, 1);
  expect(SFX_LAYERS['gl.lose'][0]!.pitch?.to).toBeUndefined();
  expect(SFX_LAYERS['gl.lose'].some(layer => layer.type === 'noise')).toBe(false);
  expect(SFX_LAYERS['gl.lose'][1]!.partials?.map(p => p.from)).toEqual([
    expect.closeTo(146.83, 1),
    expect.closeTo(174.61, 1),
    expect.closeTo(220, 1),
  ]);
  expect(SFX_LAYERS['gl.recruit'].filter(layer => layer.type === 'ks')).toHaveLength(3);
  expect(SFX_LAYERS['gl.skillOpen']).toHaveLength(2);
  expect(SFX_LAYERS['gl.skillOpen'][0]!.partials?.map(p => p.from)).toEqual([
    expect.closeTo(293.66, 1),
    expect.closeTo(349.23, 1),
    expect.closeTo(440, 1),
  ]);
  expect(SFX_LAYERS['gl.skillOpen'][1]!.partials?.map(p => p.from)).toEqual([1320, 1760]);
  expect(SFX_LAYERS['gl.skillOpen'][1]!.partials?.map(p => p.gain)).toEqual([0.1, 0.1]);
  expect(SFX_LAYERS['gl.aimedShot'][0]).toMatchObject({
    type: 'sine',
    pitch: { from: 1568 },
    gain: { peak: 0.05 },
    dur: 0.03,
  });
  expect(SFX_LAYERS['gl.floorClear'][0]!.filter).toMatchObject({ from: 2000, to: 200 });
  expect(SFX_LAYERS['gl.retreat'][0]!.filter).toMatchObject({ from: 200, to: 2000 });
  expect(SFX_LAYERS['gl.diveReturn']).toHaveLength(3);
  expect(SFX_LAYERS['gl.hitMagic']).toBe(SFX_LAYERS['gl.hitFire']);
  expect(SFX_LAYERS['gl.step']).toBe(SFX_LAYERS['gl.miss']);
});

test('the room is the recipe impulse and wet return', () => {
  expect(SOUND_ROOM.seconds).toBe(1.6);
  expect(SOUND_ROOM.damping).toBe(6000);
  expect(SOUND_ROOM.musicSend).toBe(0.22);
});
