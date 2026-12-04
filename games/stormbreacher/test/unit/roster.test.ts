import { expect, test } from 'vitest';
import type { GameModel } from '../../src/logic/game.ts';
import { resultRoster } from '../../src/logic/roster.ts';

test('the squad counts the infantry and the allies', () => {
  const roster = resultRoster({
    sectors: {} as GameModel['sectors'],
    battle: { crowd: { soldiers: [{ alive: true }, { alive: false }, { alive: true }] } },
    reserve: 6,
    allies: [
      { id: 'buddy', down: false },
      { id: 'cover-b2', down: true },
      { id: 'gunner', down: false },
    ],
    playLog: {
      infantry: 23,
      // buddy fell in a run a checkpoint retry undid, and cover-b2 fell twice: only this run's last fall is listed
      allies: [
        { id: 'buddy', at: 30 },
        { id: 'cover-b2', at: 120 },
        { id: 'cover-b2', at: 161 },
      ],
    },
  });
  expect(roster.infantry).toEqual({ alive: 2, lost: 23, reserve: 6 });
  expect(roster.allies).toEqual({
    alive: 2,
    total: 3,
    lost: [{ kit: 'sniper', at: 161 }],
  });
});

test('the arena leaves the infantry row out and still counts the allies', () => {
  const roster = resultRoster({
    sectors: null,
    battle: { crowd: { soldiers: [{ alive: true }] } },
    reserve: 0,
    allies: [],
    playLog: { infantry: 4, allies: [] },
  });
  expect(roster.infantry).toBeNull();
  expect(roster.allies).toEqual({ alive: 0, total: 0, lost: [] });
});
