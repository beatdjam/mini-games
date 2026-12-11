import { expect, test } from 'vitest';
import type { Element } from '../../src/data/types.ts';
import { ELEMENT_VOICES, SFX_LAYERS, SOUND_ROOM, SOUND_WET } from '../../src/data/sfx.ts';
import { GL_MUSIC_STYLES, GUILD_MELODY, GUILD_PROG_CHORDS, GUILD_TUNE } from '../../src/data/music.ts';

// The three rebuilt sounds keep the recipe's numbers: layer count, frequencies, time constants, levels and wet.
test('the sword keeps the recipe wind, metal pair and body', () => {
  const sword = SFX_LAYERS.sword;
  expect(sword).toHaveLength(3);
  const wind = sword[0]!;
  expect(wind.type).toBe('noise');
  expect(wind.filter).toEqual({ kind: 'bandpass', from: 5000, to: 700, q: 1.4 });
  expect(wind.gain).toMatchObject({ peak: 0.9, decayTau: 0.07 });
  const metal = sword[1]!;
  expect(metal.type).toBe('triangle');
  expect(metal.partials?.map(p => p.from)).toEqual([2400, 3600]);
  expect(metal.partials?.map(p => p.to)).toEqual([500, 800]);
  expect(metal.partials?.map(p => p.gain)).toEqual([0.5, 0.3]);
  expect(metal.partials?.map(p => p.decayTau)).toEqual([0.05, 0.035]);
  const body = sword[2]!;
  expect(body.type).toBe('sine');
  expect(body.pitch?.from).toBe(160);
  expect(body.gain).toMatchObject({ peak: 0.4, decayTau: 0.03 });
  for (const layer of sword) {
    expect(layer.dur).toBe(0.38);
    expect(layer.reverb).toBe(SOUND_WET.sword);
  }
  expect(SOUND_WET.sword).toBe(0.18);
});

test('the element keeps the recipe swell, crackles, glide, sparkles and body', () => {
  const fire = SFX_LAYERS.fire;
  expect(fire).toHaveLength(5);
  const swell = fire[0]!;
  expect(swell.type).toBe('noise');
  expect(swell.filter).toEqual({ kind: 'lowpass', from: 900 });
  expect(swell.gain).toMatchObject({ peak: 0.8, attack: 0.18, decayAt: 0.45, decayTau: 0.3 });
  const crackle = fire[1]!;
  expect(crackle.type).toBe('grain');
  expect(crackle.filter).toEqual({ kind: 'highpass', from: 1500 });
  expect(crackle.grain).toMatchObject({ count: 26, from: 0.08, to: 0.85, lenMin: 0.004, lenMax: 0.015 });
  const glide = fire[2]!;
  expect(glide.type).toBe('sine');
  expect(glide.pitch?.from).toBe(146.8);
  expect(glide.gain).toMatchObject({ peak: 0.45, shape: 'sin' });
  const sparkle = fire[3]!;
  expect(sparkle.partials?.map(p => p.from)).toEqual([587, 880, 1175]);
  expect(sparkle.partials?.map(p => p.at)).toEqual([0.55, 0.66, 0.78]);
  expect(sparkle.partials?.map(p => p.gain)).toEqual([0.22, 0.22, 0.22]);
  expect(sparkle.partials?.map(p => p.decayTau)).toEqual([0.09, 0.09, 0.09]);
  const low = fire[4]!;
  expect(low.pitch?.from).toBe(73.4);
  expect(low.start).toBe(0.08);
  expect(low.gain).toMatchObject({ peak: 0.5, decayTau: 0.35 });
  for (const layer of fire) {
    expect(layer.dur).toBe(1.1);
    expect(layer.reverb).toBe(SOUND_WET.element);
  }
  expect(SOUND_WET.element).toBe(0.3);
  // the other elements keep the same five layers and change only the glide, the lowpass and the sparkles
  for (const element of ['water', 'wind', 'earth', 'light'] as Exclude<Element, 'dark' | 'fire'>[]) {
    const layers = SFX_LAYERS[element];
    const voice = ELEMENT_VOICES[element];
    expect(layers, element).toHaveLength(5);
    expect(layers[0]!.filter?.from, element).toBe(voice.lowpass);
    expect(layers[2]!.pitch?.from, element).toBe(voice.glide);
    expect(
      layers[3]!.partials?.map(p => p.from),
      element,
    ).toEqual([...voice.sparkle]);
  }
});

test('the room is the recipe impulse and wet return', () => {
  expect(SOUND_ROOM.seconds).toBe(1.6);
  expect(SOUND_ROOM.damping).toBe(6000);
  expect(SOUND_ROOM.musicSend).toBe(0.22);
});

test('the guild keeps the recipe tempo, eight bars, three voices and chord circle', () => {
  const guild = GL_MUSIC_STYLES['gl.guild']!;
  expect(guild.bpm).toBe(80);
  expect(GUILD_TUNE.bars).toBe(8);
  expect(guild.mel!.loop).toBe(GUILD_TUNE.bars * 16);
  expect(guild.padLead).toBe(0.7);
  expect(guild.padFm).toEqual({ ratio: 0.5, amount: GUILD_TUNE.padAmount });
  expect(guild.padAttack).toBe(0.4);
  expect(guild.padPeak).toBeCloseTo(GUILD_TUNE.padGain * GUILD_TUNE.gainScale);
  expect(guild.mel!.ks).toBe(true);
  expect(guild.mel!.peak).toBeCloseTo(GUILD_TUNE.melodyGain * GUILD_TUNE.gainScale);
  expect(guild.mel!.pan).toBe(-0.3);
  expect(guild.bass!.peak).toBeCloseTo(GUILD_TUNE.bassGain * GUILD_TUNE.gainScale);
  expect(guild.bass!.blend?.map(voice => voice.level)).toEqual([0.7, 0.3]);
  expect(guild.bass!.vel?.[8]).toBeCloseTo(GUILD_TUNE.bassThirdGain / GUILD_TUNE.bassGain);
  expect(GUILD_PROG_CHORDS.map(chord => chord.join(','))).toEqual([
    '0,3,7',
    '0,3,7',
    '-2,2,5',
    '-4,0,3',
    '0,3,7',
    '0,3,7',
    '-5,-1,2',
    '-2,2,5',
  ]);
  // the variation lifts the second bar's head to D5, and the last bar holds D4 for three beats
  expect(GUILD_MELODY.find(note => note.at === 80)?.note).toBe(74);
  expect(GUILD_MELODY[GUILD_MELODY.length - 1]).toMatchObject({ note: 62, at: 116, len: 12 });
});
