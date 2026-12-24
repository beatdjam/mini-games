// The marches after a defeat, and who sets out on the next one.
import { expect, test } from 'vitest';
import { migrateStore } from '@engine/core/index.ts';
import { ROUTES } from '../../src/data/routes.ts';
import {
  allFallen,
  defaultSave,
  isOpenTo,
  MIGRATIONS,
  recordClear,
  rosterFor,
  SAVE_VERSION,
  type SaveData,
} from '../../src/logic/save.ts';
import { newSortie, retrySortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Controls, Game, March, Mission } from '../../src/logic/types.ts';

const still: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: false, dash: false, aim: null };
function run(g: Game, c: Controls, sec: number): void {
  for (let i = 0; i < sec * 60; i++) stepSortie(g, c, 1 / 60);
}
function marching(mission: Mission, roster: string[] = []): { g: Game; march: March } {
  const g = newSortie(mission, () => {}, roster);
  if (!g.march) throw new Error(`${mission} is not a march`);
  return { g, march: g.march };
}
const lose = (g: Game): void => {
  g.phase = 'lost';
  g.deaths++;
  retrySortie(g);
};

test('knocked down while the charge burns, the sappers can set it again', () => {
  const { g, march } = marching('station');
  const wall = g.walls[0];
  march.part = 1;
  march.checkpoint = { ...march.checkpoint, part: 1, z: ROUTES.station.walls[0].z + 14 };
  wall.parts[0].fuse = 1;
  g.blowing = { wall, part: wall.parts[0], t: 1, lit: true };
  lose(g);
  expect(g.blowing).toBeNull();
  run(g, still, 1);
  expect(g.sappers).not.toBeNull();
});
test('knocked down behind a wall that has just gone, the wall is there again', () => {
  const { g, march } = marching('town');
  const wall = g.walls[1];
  march.part = 3;
  march.checkpoint = { ...march.checkpoint, part: 3 };
  Object.assign(wall.parts[0], { alive: false, fuse: 1 });
  wall.gap = wall.parts[0];
  lose(g);
  expect(wall.gap).toBeNull();
  expect(wall.parts[0].alive).toBe(true);
});
test('a lorry that was lost stays lost, the others are patched up to half', () => {
  const { g, march } = marching('bridge');
  Object.assign(march.trucks[0], { dead: true, hp: 0 });
  march.trucks[1].hp = 10;
  lose(g);
  const [lost, hurt, whole] = march.trucks;
  expect(lost.dead).toBe(true);
  expect(hurt.hp).toBe(hurt.maxHp * 0.5);
  expect(whole.hp).toBe(whole.maxHp);
});
test('with the whole convoy lost, the part begins again with the lorries it had', () => {
  const { g, march } = marching('bridge');
  for (const t of march.trucks) Object.assign(t, { dead: true, hp: 0 });
  lose(g);
  expect(march.trucks.every(t => !t.dead)).toBe(true);
});
test('nobody who joins after a defeat has the name of a man who is there', () => {
  for (let deaths = 0; deaths < 12; deaths++) {
    const { g, march } = marching('capital', ['r0', 'r4']);
    march.checkpoint.men = [
      { name: 'r0', vet: true },
      { name: 'r4', vet: true },
    ];
    g.deaths = deaths;
    lose(g);
    const names = g.men.map(m => m.name);
    expect(new Set(names).size, names.join(' ')).toBe(names.length);
  }
});
test('each mission sets out with the men of the one before, however often an old one is played', () => {
  const save = defaultSave();
  const won = (mission: Mission, men: string[], fallen: string[]): void =>
    recordClear(save, { mission, sec: 60, men, fallen });
  won('beach', ['s0', 's1', 's2'], ['s3']);
  won('church', ['s0', 's1'], ['s2']);
  won('bridge', ['s0'], ['s1']);
  won('church', ['s0', 's1', 's2'], []);
  expect(rosterFor(save, 'town')).toEqual(['s0']);
  expect(rosterFor(save, 'bridge')).toEqual(['s0', 's1', 's2']);
  expect(allFallen(save)).toEqual(['s3', 's1']);
  expect(isOpenTo(save, 'town')).toBe(true);
  expect(isOpenTo(save, 'station')).toBe(false);
});
test('a save from before the marches keeps its men and its records', () => {
  const beach = { clears: 2, bestSec: 100, mostMen: 7 };
  const raw = { v: 1, roster: ['s4', 's5'], records: { ...defaultSave().records, beach } };
  const save = migrateStore({ ...defaultSave(), ...raw } as SaveData, raw, SAVE_VERSION, MIGRATIONS);
  expect(save.v).toBe(SAVE_VERSION);
  expect(rosterFor(save, 'church')).toEqual(['s4', 's5']);
  expect(save.records.beach).toEqual(beach);
  expect(save.records.capital.clears).toBe(0);
  expect(allFallen(save)).toEqual([]);
});
