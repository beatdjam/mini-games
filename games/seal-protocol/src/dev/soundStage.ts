// A small made-up school and a dive in it, for hearing and measuring the sound without the rules.
import { createRng } from '@engine/core/index.ts';
import type { KindId } from '../data/ids.ts';
import type { Room, RoomKind, School, Spot, Wall } from '../data/school/types.ts';
import type { Foe, Game } from '../logic/types.ts';

const room = (id: string, kind: RoomKind, x0: number, z0: number, x1: number, z1: number, high: number): Room => ({
  id,
  kind,
  x0,
  z0,
  x1,
  z1,
  high,
  level: 0,
  lamps: true,
  start: false,
});
const wall = (x0: number, z0: number, x1: number, z1: number): Wall => ({
  x0,
  z0,
  x1,
  z1,
  level: 0,
  low: 0,
  high: 3.2,
  window: false,
});
// a corridor along x, a classroom, a toilet and stairs north of it, the gym in the east, the yard in the south
export const ROOMS: readonly Room[] = [
  room('corridor', 'corridor', -20, -2, 20, 2, 3),
  room('class', 'class', -10, -10, 0, -2, 3),
  room('toilet', 'toilet', 0, -8, 5, -2, 3),
  room('stairs', 'stairs', 5, -8, 9, -2, 7),
  room('gym', 'gym', 20, -14, 42, 16, 9),
  room('yard', 'yard', -20, 2, 20, 26, 0),
];
const spot: Spot = { x: 0, z: 0, level: 0, yaw: 0, room: 'corridor' };
const SCHOOL: School = {
  rooms: [...ROOMS],
  walls: [
    wall(-10, -2, -6, -2),
    wall(-4.4, -2, 1, -2),
    wall(2.6, -2, 6, -2),
    wall(-20, 2, 20, 2),
    wall(0, -10, 0, -2),
    wall(5, -8, 5, -2),
    wall(20, -14, 20, -1),
    wall(20, 1, 20, 16),
  ],
  doors: [],
  stairs: [],
  blocks: [],
  places: { stage: spot, music: spot, science: spot, shrine: spot },
  spots: { trace: [], pool: [], paper: [], relic: [], supply: [], loot: [], foe: [], anomaly: [], switch: [] },
  start: spot,
  exits: { gate: spot, back: spot },
};
export function standIn(g: Game, id: string): void {
  const r = ROOMS.find(one => one.id === id) ?? ROOMS[0];
  g.p.x = (r.x0 + r.x1) / 2;
  g.p.z = (r.z0 + r.z1) / 2;
}
export function createStage(kind: KindId): Game {
  return {
    seed: 1,
    rng: createRng(1),
    t: 0,
    stage: 'search',
    school: SCHOOL,
    p: {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vz: 0,
      hp: 100,
      crouch: 0,
      aim: 0,
      sprinting: false,
      torch: true,
      doing: 'none',
      doT: 0,
      doFor: 0,
      ammo: 'ball',
      mag: 30,
      reserve: { ball: 90, salt: 60, iron: 60, paper: 60 },
      nextAmmo: 'ball',
      spread: 0,
      bandages: 2,
      bellT: 99,
      hurtT: 99,
    },
    foes: [],
    anomaly: {
      kind,
      x: 0,
      y: 0,
      z: -9,
      yaw: 0,
      state: 'hidden',
      stateT: 0,
      bind: 0,
      wrath: 0,
      charge: 0,
      open: 0,
      goal: null,
    },
    taint: 0,
    truth: { kind, bind: 'salt', calm: 'comb', place: 'stage' },
    left: { kind: [], bind: [], calm: [], place: [] },
    chosen: { kind: null, bind: null, calm: null, place: null },
    clues: [],
    props: [],
    lit: {},
    relics: [],
    loot: [],
    altar: null,
    near: null,
    kills: 0,
    emit: () => {},
  };
}
export const createFoe = (id: number, kind: Foe['kind'], x: number, z: number): Foe => ({
  id,
  kind,
  x,
  y: 0,
  z,
  yaw: 0,
  hp: 60,
  maxHp: 60,
  state: 'walk',
  stateT: 0,
  shroud: 1,
});
