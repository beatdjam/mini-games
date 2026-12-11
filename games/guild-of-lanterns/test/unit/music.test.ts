import { expect, test } from 'vitest';
import { MUSIC_STYLES } from '@engine/audio/index.ts';
import { BATTLE_BACKDROPS, type BattleBackdropId } from '../../src/data/view.ts';
import { LEAGUES, leagueMatchIndexes } from '../../src/data/leagues.ts';
import {
  FIELD_MUSIC,
  JINGLES,
  MUSIC_SCENES,
  SCENE_MUSIC,
  STRONG_LEAGUES,
  isStrongMatch,
  sceneMusic,
} from '../../src/data/music.ts';

const fields = Object.keys(BATTLE_BACKDROPS) as BattleBackdropId[];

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

test('every jingle names a song that exists and lasts a moment', () => {
  for (const [kind, jingle] of Object.entries(JINGLES)) {
    expect(MUSIC_STYLES[jingle.style], kind).toBeDefined();
    expect(jingle.ms, kind).toBeGreaterThan(0);
  }
});
