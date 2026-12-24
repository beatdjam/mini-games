// The same seed plays the same sortie. A change that is not meant to touch the rules must leave these numbers alone;
// one that is meant to changes them, and the new ones go in here (the failure prints them).
import { expect, test } from 'vitest';
import type { Game, Mission } from '../../src/logic/types.ts';
import { FPS, runSortie } from '../bots/run.ts';

function mix(hash: number, v: number): number {
  return Math.imul(hash ^ Math.round(v * 1e4), 16777619) >>> 0;
}
function look(hash: number, g: Game): number {
  const m = g.mech;
  let h = [m.x, m.z, m.yaw, m.hp, m.press, m.guard, g.bullets.length, g.kills].reduce(mix, hash);
  for (const p of [...g.men, ...g.enemies]) h = [p.x, p.z, p.hp].reduce(mix, h);
  return h;
}
function pin(mission: Mission, seed: number, skill: number, care = true): string {
  let hash = 2166136261;
  const { g, frames, won } = runSortie({
    mission,
    seed,
    skill,
    care,
    each: (game, frame) => {
      if (frame % FPS === 0) hash = look(hash, game);
    },
  });
  return `${won ? 'won' : 'not yet'} ${frames} frames, ${g.deaths} deaths, ${g.lostMen} lost, ${hash.toString(16)}`;
}
test('the beach', () => {
  expect([pin('beach', 1, 0.8), pin('beach', 2, 0.3), pin('beach', 3, 0.8, false)]).toMatchInlineSnapshot(`
    [
      "won 6251 frames, 0 deaths, 7 lost, 589d0f3d",
      "won 6127 frames, 0 deaths, 8 lost, f4ac014e",
      "won 6358 frames, 0 deaths, 13 lost, 61c200fa",
    ]
  `);
});
test('the church', () => {
  expect([pin('church', 5, 0.8), pin('church', 6, 0.3), pin('church', 7, 0.8, false)]).toMatchInlineSnapshot(`
    [
      "won 7964 frames, 0 deaths, 2 lost, 2936a4fe",
      "won 9115 frames, 1 deaths, 14 lost, b4c008db",
      "not yet 18000 frames, 8 deaths, 11 lost, 125b71ae",
    ]
  `);
});
