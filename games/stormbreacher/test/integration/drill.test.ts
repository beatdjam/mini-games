// The drill can be finished by doing what it asks, and nothing done wrong in it can end it or shut the way.
import { expect, test } from 'vitest';
import { DRILL } from '../../src/data/field.ts';
import { DRILL_TUNE } from '../../src/data/tune.ts';
import { seedDice } from '../../src/logic/dice.ts';
import { newSortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Controls, Game } from '../../src/logic/types.ts';
import { newMind } from '../bots/beachBot.ts';
import { drillBot } from '../bots/drillBot.ts';
import { FPS, runSortie } from '../bots/run.ts';

const still: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: false, dash: false, aim: null };
function idle(g: Game, c: Controls, sec: number): void {
  for (let i = 0; i < sec * FPS; i++) stepSortie(g, c, 1 / FPS);
}
function finish(g: Game): void {
  const mind = newMind();
  for (let i = 0; i < 240 * FPS && g.phase === 'play'; i++) stepSortie(g, drillBot(g, mind, 1), 1 / FPS);
}
test('doing what it asks takes about a minute, and everyone is still there', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { g, frames, won } = runSortie({ mission: 'drill', seed, maxSec: 240 });
    expect(won).toBe(true);
    expect(frames / FPS).toBeLessThan(100);
    expect(g.lostMen).toBe(0);
    expect(g.mech.hp).toBe(100);
  }
});
test('standing in the fire without the shield does no harm', () => {
  seedDice(1);
  const g = newSortie('drill', () => {});
  idle(g, still, 30);
  expect(g.lesson.n).toBe(1);
  expect(g.mech.hp).toBe(100);
  finish(g);
  expect(g.phase).toBe('won');
});
test('holding the shield until it bursts, or missing the shell, only costs time', () => {
  seedDice(2);
  const g = newSortie('drill', () => {});
  idle(g, { ...still, guard: true, yaw: 0.35 }, 60);
  expect(g.phase).toBe('play');
  finish(g);
  expect(g.phase).toBe('won');

  const missed = newSortie('drill', () => {});
  const mind = newMind();
  for (let i = 0; i < 240 * FPS && missed.lesson.n < 4; i++) stepSortie(missed, drillBot(missed, mind, 1), 1 / FPS);
  missed.mech.z = DRILL.wallZ - 10;
  idle(missed, still, DRILL_TUNE.reload + DRILL_TUNE.aim + 1);
  expect(missed.lesson.n).toBe(4);
  finish(missed);
  expect(missed.phase).toBe('won');
});
