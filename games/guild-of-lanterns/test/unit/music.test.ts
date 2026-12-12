import { expect, test } from 'vitest';
import { MUSIC_STYLES, type MusicStyle } from '@engine/audio/index.ts';
import '../../../sector-dive/src/data/music.ts'; // its table fills MUSIC_STYLES too, for the comparison below
import { LEAGUES, leagueMatchIndexes } from '../../src/data/leagues.ts';
import {
  BATTLE_FIELDS,
  BATTLE_TUNE,
  FIELD_COLORS,
  GL_MUSIC_STYLES,
  GUILD_MELODY,
  GUILD_PROG_CHORDS,
  GUILD_TUNE,
  JINGLES,
  MUSIC_SCENES,
  STRONG_LEAGUES,
  isStrongMatch,
  sceneMusic,
} from '../../src/data/music.ts';
import { SFX_GAP } from '../../src/data/sfx.ts';
import { BATTLE_BACKDROPS, type BattleBackdropId } from '../../src/data/view.ts';

const fields = Object.keys(BATTLE_BACKDROPS) as BattleBackdropId[];
const BAR = 16;
const DORIAN = [2, 4, 5, 7, 9, 11, 0]; // D E F G A B C (pitch classes)
const SECTOR_DIVE_NAMES = ['BASE', 'DATA', 'FORGE', 'NOISE', 'RUIN', 'KWLN', 'CITY'];

function sectorDiveStyles(): MusicStyle[] {
  return SECTOR_DIVE_NAMES.map(name => MUSIC_STYLES[name]).filter((st): st is MusicStyle => st !== undefined);
}
// The first bar on a 16-step grid, each note as its interval from the bar's first note; the same shape gives the same
// string. Sector Dive's arp patterns use chord-tone numbers instead of semitones, but an exact match of the grid and
// the relative values would still mean the same opening shape.
function barShape(slots: readonly (number | null)[]): string {
  return slots.map(v => (v === null ? '_' : String(v))).join(',');
}
function melodyShape(st: MusicStyle): string {
  const notes = (st.mel?.events ?? []).filter(e => e.at < BAR).sort((a, b) => a.at - b.at);
  const base = notes[0]?.note ?? 0;
  const slots = new Array<number | null>(BAR).fill(null);
  for (const note of notes) slots[note.at] = note.note - base;
  return barShape(slots);
}
function voiceCount(st: MusicStyle): number {
  return (
    1 + // the pad is part of every style
    (st.mel ? 1 : 0) +
    (st.bass ? 1 : 0) +
    (st.arp ? 1 : 0) +
    (st.kick || st.snare || st.hat || st.clank || st.drip ? 1 : 0)
  );
}
function styleOf(scene: (typeof MUSIC_SCENES)[number], field: BattleBackdropId): MusicStyle {
  const name = sceneMusic(scene, field);
  const st = MUSIC_STYLES[name];
  expect(st, name).toBeDefined();
  return st;
}

test('every screen on every battlefield names a song that exists', () => {
  for (const scene of MUSIC_SCENES) {
    for (const field of fields) {
      const name = sceneMusic(scene, field);
      expect(MUSIC_STYLES[name], `${scene} on ${field} plays ${name}`).toBeDefined();
    }
  }
});

test('the six battlefields share one fight: same melody, chords and tempo, only the colour changes', () => {
  expect(Object.keys(FIELD_COLORS).sort()).toEqual([...fields].sort());
  expect([...BATTLE_FIELDS].sort()).toEqual([...fields].sort());
  const first = styleOf('fight', 'yard');
  for (const field of fields) {
    const fight = styleOf('fight', field);
    const strong = styleOf('strong', field);
    const color = FIELD_COLORS[field];
    expect(fight.bpm, field).toBe(BATTLE_TUNE.bpm);
    expect(strong.bpm, field).toBe(BATTLE_TUNE.bpm);
    expect(fight.mel!.events, field).toBe(first.mel!.events);
    expect(strong.mel!.events, field).toBe(first.mel!.events);
    expect(fight.prog.join(','), field).toBe(first.prog.join(','));
    expect(strong.prog.join(','), field).toBe(first.prog.join(','));
    expect(fight.send).toBe(color.send);
    expect(fight.padFm!.amount).toBeCloseTo(GUILD_TUNE.padAmount * color.padFmMul);
    expect(fight.padCut).toBeCloseTo(BATTLE_TUNE.padCut * color.padCutMul);
    expect(fight.mel!.cut).toBeCloseTo(BATTLE_TUNE.melodyCut * color.pluckCutMul);
    expect(fight.kit!.gain).toBeCloseTo(color.drumGain);
    expect(strong.kit!.gain).toBeCloseTo(color.drumGain * BATTLE_TUNE.strongPeakMul);
    expect(fight.padPeak).toBe(0); // no pad in a normal fight
    expect(strong.padPeak).toBeCloseTo(BATTLE_TUNE.padPeak * BATTLE_TUNE.strongPeakMul);
    expect(strong.mel!.peak).toBeCloseTo(fight.mel!.peak * BATTLE_TUNE.strongPeakMul);
    if (color.ambience) expect(fight.ambience, field).toBeDefined();
    else expect(fight.ambience, field).toBeUndefined();
  }
});

test('the strong fight keeps the fight’s melody and chords, brings the pad back and puts a snare on every beat', () => {
  for (const field of fields) {
    const fight = styleOf('fight', field);
    const strong = styleOf('strong', field);
    expect(strong.mel!.events, field).toBe(fight.mel!.events);
    expect(strong.progChords, field).toBe(fight.progChords);
    expect(fight.padPeak, field).toBe(0);
    expect(strong.padPeak, field).toBeGreaterThan(0);
    for (const step of [0, 4, 8, 12]) expect(strong.snare![step], `${field} ${step}`).toBe(1);
  }
});

test('the build screen keeps the guild tempo, thins the melody, drops the pad and bass outside the bar head', () => {
  const build = GL_MUSIC_STYLES['gl.build'];
  expect(build.bpm).toBe(GUILD_TUNE.bpm);
  expect(build.padPeak).toBe(0);
  expect(build.kick ?? build.snare ?? build.hat).toBeUndefined();
  expect(build.bass!.pat.filter((v, step) => v !== 0 && step !== 0)).toEqual([]);
  const thinned = GUILD_MELODY.filter((_, index) => index % 2 === 0);
  // the 8-bar line over the 32-bar loop, minus the note in the final bar that lets the loop breathe
  expect(build.mel!.events).toHaveLength(thinned.length * 4 - 1);
  expect(build.progChords).toBe(GUILD_PROG_CHORDS);
});

test('the fight is the recipe’s 112 BPM, eighth bass and three drums, with the theme chopped short', () => {
  const fight = styleOf('fight', 'yard');
  expect(fight.bpm).toBe(112);
  expect(fight.bass!.pat.slice(0, 14)).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
  expect(fight.kick).toBeDefined();
  expect(fight.snare).toBeDefined();
  expect(fight.hat).toBeDefined();
  expect(fight.kit!.kick).toEqual({ from: 120, to: 40, sweep: 0.09, len: 0.09 });
  expect(fight.kit!.snare).toEqual({ cut: 1800, len: 0.08 });
  expect(fight.kit!.hat).toEqual({ cut: 6000, len: 0.03 });
  const firstBar = fight.mel!.events.filter(e => e.at < BAR);
  expect(firstBar.map(e => e.at)).toEqual([0, 2, 4, 6]);
  for (const event of firstBar) expect(event.len).toBeLessThan(2);
  expect(fight.prog).toEqual([0, 0, 6, 5, 0, 0, 3, 6]);
});

test('the dungeon is 70 BPM over a Dm and B♭ pad, with the theme’s first two notes and water and wind', () => {
  const dungeon = GL_MUSIC_STYLES['gl.dungeon'];
  expect(dungeon.bpm).toBe(70);
  expect(dungeon.progChords).toEqual([GUILD_PROG_CHORDS[0], GUILD_PROG_CHORDS[3]]);
  expect(dungeon.mel!.events.map(e => e.note)).toEqual(
    expect.arrayContaining([GUILD_MELODY[0].note, GUILD_MELODY[1].note]),
  );
  for (const event of dungeon.mel!.events)
    expect([GUILD_MELODY[0].note, GUILD_MELODY[1].note], String(event.at)).toContain(event.note);
  expect(dungeon.ambience!.drips).toMatchObject({ from: 1500, to: 600, len: 0.07 });
  expect(dungeon.ambience!.beds![0]).toMatchObject({ filter: 'lowpass', cut: 400 });
  expect(dungeon.bass).toBeUndefined();
  expect(dungeon.kick ?? dungeon.snare ?? dungeon.hat).toBeUndefined();
});

test('each league ends on a strong match, and the upper leagues are strong throughout', () => {
  for (const league of LEAGUES) {
    const indexes = leagueMatchIndexes(league);
    const last = indexes[indexes.length - 1];
    expect(last, league.id).toBeDefined();
    expect(isStrongMatch(last!), league.id).toBe(true);
    const upper = STRONG_LEAGUES.includes(league.id);
    for (const index of indexes) expect(isStrongMatch(index), `${league.id} ${index}`).toBe(upper || index === last);
  }
});

test('every jingle names an effect that exists and lasts a moment', () => {
  for (const [kind, jingle] of Object.entries(JINGLES)) {
    expect(SFX_GAP[jingle.sound], kind).toBeGreaterThan(0);
    expect(jingle.ms, kind).toBeGreaterThan(0);
  }
  // the whole guild's clear and a league's conquest are the same fanfare
  expect(JINGLES.clear.sound).toBe('gl.conquest');
  expect(JINGLES.clear.ms).toBe(JINGLES.conquest.ms);
});

test('every song has a melody and no chord-tone arpeggio', () => {
  for (const [name, st] of Object.entries(GL_MUSIC_STYLES)) {
    expect(st.mel, name).toBeDefined();
    expect(st.mel!.events.length, name).toBeGreaterThan(0);
    expect(st.arp, name).toBeUndefined();
  }
});

test('every melody note stays in D dorian', () => {
  for (const name of Object.keys(GL_MUSIC_STYLES)) {
    for (const event of GL_MUSIC_STYLES[name].mel!.events)
      expect(DORIAN, `${name} ${event.note}`).toContain(event.note % 12);
  }
  for (const note of GUILD_MELODY) expect(DORIAN).toContain(note.note % 12);
});

test('no song shares a chord loop or a melodic shape with Sector Dive', () => {
  const dive = sectorDiveStyles();
  expect(dive.length).toBe(SECTOR_DIVE_NAMES.length);
  for (const [name, st] of Object.entries(GL_MUSIC_STYLES)) {
    const line = melodyShape(st);
    for (const other of dive) {
      expect(st.prog.join(','), name).not.toBe(other.prog.join(','));
      const arp = new Array<number | null>(BAR).fill(null);
      (other.arp?.pat ?? []).forEach((v, i) => {
        if (i < BAR && v >= 0) arp[i] = v;
      });
      expect(line, name).not.toBe(barShape(arp));
    }
  }
});

test('no song has more than four voices', () => {
  for (const [name, st] of Object.entries(GL_MUSIC_STYLES)) expect(voiceCount(st), name).toBeLessThanOrEqual(4);
});

test('every full song loops over 32 to 64 bars and rests its melody in the final bar', () => {
  for (const [name, st] of Object.entries(GL_MUSIC_STYLES)) {
    const bars = (st.mel!.loop ?? BAR) / BAR;
    // the guild is the recipe's 8-bar theme and ends on its held D4, not a rest
    if (name === 'gl.guild') {
      expect(bars, name).toBe(8);
      continue;
    }
    expect(bars, name).toBeGreaterThanOrEqual(32);
    expect(bars, name).toBeLessThanOrEqual(64);
    const lastBar = (bars - 1) * BAR;
    expect(
      st.mel!.events.some(e => e.at >= lastBar),
      name,
    ).toBe(false);
  }
});

test('no fight uses a four-on-the-floor kick', () => {
  for (const field of fields) {
    const kick = styleOf('fight', field).kick ?? [];
    expect(
      [0, 4, 8, 12].every(step => kick[step] === 1),
      field,
    ).toBe(false);
  }
});
