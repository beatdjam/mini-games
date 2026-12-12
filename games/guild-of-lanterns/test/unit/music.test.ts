import { expect, test } from 'vitest';
import { MUSIC_STYLES, type MusicStyle } from '@engine/audio/index.ts';
import '../../../sector-dive/src/data/music.ts'; // its table fills MUSIC_STYLES too, for the comparison below
import { BATTLE_BACKDROPS, type BattleBackdropId } from '../../src/data/view.ts';
import { LEAGUES, leagueMatchIndexes } from '../../src/data/leagues.ts';
import { SFX_GAP } from '../../src/data/sfx.ts';
import {
  FIELD_MUSIC,
  GL_MUSIC_STYLES,
  JINGLES,
  MUSIC_SCENES,
  SCENE_MUSIC,
  STRONG_LEAGUES,
  THEME_MELODY,
  isStrongMatch,
  sceneMusic,
} from '../../src/data/music.ts';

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

test('the scene table covers every screen', () => {
  expect(Object.keys(SCENE_MUSIC).sort()).toEqual([...MUSIC_SCENES].sort());
});

test('every screen and every battlefield names a song that exists', () => {
  for (const scene of MUSIC_SCENES) {
    for (const field of fields) {
      const name = sceneMusic(scene, field);
      expect(MUSIC_STYLES[name], `${scene} on ${field} plays ${name}`).toBeDefined();
    }
  }
});

test('every battlefield has its own song', () => {
  expect(Object.keys(FIELD_MUSIC).sort()).toEqual([...fields].sort());
  for (const field of fields) expect(MUSIC_STYLES[FIELD_MUSIC[field]], field).toBeDefined();
  const names = Object.values(FIELD_MUSIC);
  expect(new Set(names).size).toBe(names.length);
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
  for (const note of THEME_MELODY) expect(DORIAN).toContain(note % 12);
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
  for (const name of [
    'gl.fieldYard',
    'gl.fieldForest',
    'gl.fieldHighland',
    'gl.fieldCrypt',
    'gl.fieldStorm',
    'gl.fieldCave',
  ]) {
    const kick = GL_MUSIC_STYLES[name].kick ?? [];
    expect(
      [0, 4, 8, 12].every(step => kick[step] === 1),
      name,
    ).toBe(false);
  }
});
