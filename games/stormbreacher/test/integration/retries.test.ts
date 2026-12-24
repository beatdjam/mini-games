// Falling is never the end: from every part of every mission, at any moment of it, the next try can be won.
import { expect, test } from 'vitest';
import { MARCH_IDS } from '../../src/data/routes.ts';
import { lose } from '../../src/logic/combat.ts';
import { seedDice } from '../../src/logic/dice.ts';
import { newSortie, retrySortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Game, Mission } from '../../src/logic/types.ts';
import { newMind } from '../bots/beachBot.ts';
import { BOTS } from '../bots/bots.ts';
import { FPS } from '../bots/run.ts';

const SKILL = 0.8;
const ENOUGH_SEC = 700;
const TIMEOUT = 240_000; // hundreds of sorties

const partOf = (g: Game): number => (g.march ? g.march.part : g.mission === 'church' ? g.night.part : g.zone);
// what is going on, besides the time: each of these is a moment of its own to fall in
const scenes: Record<string, (g: Game) => boolean> = {
  'the sappers are at work': g => (g.sappers?.part.fuse ?? 0) > 0.5,
  'the charge burns': g => !!g.blowing?.lit,
  'the hole is swept': g => !!g.blowing && !g.blowing.lit,
  'a charge runs': g => !!g.mech.charge,
  'a great gun aims': g => g.gun.st === 'aim' || !!g.march?.cannons.some(c => c.st === 'aim'),
  'a shell is on the shield': g => g.mech.shell,
  'a shell flies back': g => g.thrown !== null,
  'the shield is broken': g => g.mech.broken > 0,
};
interface Moment {
  words: string;
  g: Game;
}
const copy = (g: Game): Game => {
  const { emit, ...state } = g;
  return { ...structuredClone(state), emit };
};
function step(g: Game, mind: ReturnType<typeof newMind>): void {
  stepSortie(g, BOTS[g.mission](g, mind, SKILL), 1 / FPS);
}
// Plays the mission once and keeps a copy of it at `secs` into every part, and at the first of each scene in it.
function moments(mission: Mission, seed: number, secs: number[]): Moment[] {
  seedDice(seed);
  const g = newSortie(mission, () => {});
  const mind = newMind();
  const kept = new Map<string, Game>();
  let part = -1;
  let since = 0;
  for (let i = 0; i < ENOUGH_SEC * FPS && g.phase !== 'won'; i++) {
    if (partOf(g) !== part) {
      part = partOf(g);
      since = 0;
    }
    const now = [
      ...secs.filter(sec => since >= sec).map(sec => `${sec} s`),
      ...Object.keys(scenes).filter(name => scenes[name](g)),
    ];
    for (const words of now.map(w => `part ${part}, ${w}`)) if (!kept.has(words)) kept.set(words, copy(g));
    step(g, mind);
    since += 1 / FPS;
    if (g.phase === 'lost') retrySortie(g);
  }
  expect(g.phase, `${mission}, seed ${seed}`).toBe('won');
  return [...kept].map(([words, at]) => ({ words, g: at }));
}
function winsAfterFalling({ words, g }: Moment): void {
  const part = partOf(g);
  lose(g, 'mech');
  retrySortie(g);
  expect(partOf(g), `${words}: begins again there`).toBeLessThanOrEqual(part);
  expect([g.enemies.length, g.bullets.length, g.zones.length, g.mech.shell, g.thrown, g.mech.charge], words).toEqual([
    0,
    0,
    0,
    false,
    null,
    null,
  ]);
  const mind = newMind();
  for (let i = 0; i < ENOUGH_SEC * FPS && g.phase !== 'won'; i++) {
    step(g, mind);
    if (g.phase === 'lost') retrySortie(g);
  }
  expect(g.phase, `${g.mission}, ${words}: stopped in part ${partOf(g)}`).toBe('won');
}
const PLAN: [Mission, number[], number[]][] = [
  ...MARCH_IDS.map((id): [Mission, number[], number[]] => [id, [1, 2], [0, 2, 7, 15]]),
  ['beach', [1], [0, 3, 12]],
  ['church', [1], [0, 6]],
];
test.each(PLAN)(
  '%s: whenever the mech falls, the sortie can go on to the end',
  (mission, seeds, secs) => {
    for (const seed of seeds) for (const moment of moments(mission, seed, secs)) winsAfterFalling(moment);
  },
  TIMEOUT,
);
