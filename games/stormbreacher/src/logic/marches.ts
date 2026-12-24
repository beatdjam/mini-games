// The four marches, part by part. Each brings one new way to use what the drill taught.
import { BRIDGE, CAPITAL, type MarchId, ROUTES, STATION, TOWN } from '../data/routes.ts';
import { addCannon, liveCannons } from './cannon.ts';
import { chat, count, say, spawnEnemy } from './combat.ts';
import { roll } from './dice.ts';
import {
  cannonGoal,
  fromAhead,
  fromSide,
  goTo,
  hounds,
  type Leg,
  once,
  opened,
  order,
  reached,
  sapperGoal,
  sendRam,
  snipersAt,
  tell,
  trickle,
  wallGoal,
} from './marchTools.ts';
import { onRiver } from './terrain.ts';
import type { Game } from './types.ts';
import { blowIn } from './walls.ts';

const side = (): number => (roll() < 0.5 ? -1 : 1);
const barge = (g: Game, x: number, offset = 0): void =>
  void spawnEnemy(g, 'barge', x * BRIDGE.bargeX, onRiver(g.mech.z - 40), { offset, lift: BRIDGE.bargeLift });

// 3. The bridge: three lorries behind the mech, and fire from the river on both sides.
const bridge: Leg[] = [
  {
    enter(g) {
      tell(g, 'bridgeStart', 4.6);
      fromAhead(g, 5);
    },
    step(g, march, dt) {
      once(march, 'order', march.t > 5, () => order(g, 'bridgeOrder'));
      once(march, 'chat', march.t > 9, () => chat(g, 'bridgeChat1', march.part));
      trickle(g, march, dt, 7, 4, () => fromAhead(g, 4));
      return goTo('escort', -1432);
    },
    done: g => reached(g, -1428),
  },
  {
    enter(g) {
      tell(g, 'bridgeBarges', 4.6);
      barge(g, -1);
    },
    step(g, march, dt) {
      once(march, 'other', march.t > 11, () => barge(g, 1, 2));
      trickle(g, march, dt, 8, 5, () => fromAhead(g, 4));
      return wallGoal(g.walls[0]);
    },
    done: g => opened(g, 0),
  },
  {
    enter(g) {
      tell(g, 'bridgeBoth', 4);
      barge(g, 1);
      barge(g, -1, 2.7);
    },
    step(g, march, dt) {
      once(march, 'hounds', march.t > 7, () => hounds(g, 3));
      once(march, 'more', march.t > 16, () => hounds(g, 3));
      once(march, 'chat', march.t > 4.5, () => chat(g, 'bridgeChat2', march.part));
      trickle(g, march, dt, 8, 5, () => fromAhead(g, 4));
      return goTo('escort', -1488);
    },
    done: g => reached(g, -1484) && count(g, 'barge') < 2,
  },
  {
    enter(g) {
      tell(g, 'bridgeRam', 4);
      sendRam(g);
    },
    step(g, march, dt) {
      once(march, 'barge', march.t > 6, () => barge(g, side()));
      trickle(g, march, dt, 8, 5, () => fromAhead(g, 5));
      return wallGoal(g.walls[1]);
    },
    done: g => opened(g, 1),
  },
  {
    enter(g, march) {
      tell(g, 'bridgeBoat', 4.6);
      addCannon(march, 'boat', { x: BRIDGE.boatX, y: 6, z: BRIDGE.boatZ }, 2);
    },
    step(g, march, dt) {
      once(march, 'barge', march.t > 9, () => barge(g, -1));
      trickle(g, march, dt, 9, 4, () => fromAhead(g, 4));
      return cannonGoal(g, march);
    },
    done: g => !liveCannons(g).length,
  },
  {
    enter(g) {
      tell(g, 'bridgeBank', 4);
      fromAhead(g, 7);
      spawnEnemy(g, 'tank', 0, ROUTES.bridge.endZ - 26, { stop: ROUTES.bridge.endZ - 14, cd: 3 });
    },
    step(g, march, dt) {
      once(march, 'hounds', march.t > 8, () => hounds(g, 3));
      trickle(g, march, dt, 9, 5, () => fromAhead(g, 4));
      const tank = g.enemies.find(e => e.kind === 'tank');
      if (tank && reached(g, ROUTES.bridge.endZ + 24)) return { key: 'tank', x: tank.x, z: tank.z, need: 50 };
      return goTo('escort', ROUTES.bridge.endZ + 4);
    },
    done: g => reached(g, ROUTES.bridge.endZ + 8) && !count(g, 'tank'),
  },
];

const window = (s: number, z: number): [number, number, number] => [s * (TOWN.frontX - 0.6), z, TOWN.windowY];
// 4. The town: snipers put a line on one man. Step into it, and give the shot back.
const town: Leg[] = [
  {
    enter(g) {
      tell(g, 'townStart', 4.4);
      snipersAt(g, [window(1, -1934)]);
    },
    step: (g, march, dt) => {
      once(march, 'how', march.t > 5, () => tell(g, 'townSniper', 5));
      trickle(g, march, dt, 9, 3, () => fromAhead(g, 3));
      return goTo('snipers', -1934, { targets: count(g, 'sniper') });
    },
    done: g => !count(g, 'sniper'),
  },
  {
    enter(g) {
      tell(g, 'townStreet', 4);
      fromSide(g, 4, -1);
      snipersAt(g, [window(-1, -1944)]);
    },
    step(g, march, dt) {
      once(march, 'chat', march.t > 4.5, () => chat(g, 'townChat1', march.part));
      once(march, 'right', march.t > 8, () => fromSide(g, 4, 1));
      trickle(g, march, dt, 8, 5, () => fromSide(g, 4, side()));
      return wallGoal(g.walls[0]);
    },
    done: g => opened(g, 0),
  },
  {
    enter(g) {
      tell(g, 'townSquare', 4.4);
      fromSide(g, 5, 1);
      snipersAt(g, [window(-1, -1992), window(1, -1996)]);
    },
    step(g, march, dt) {
      once(march, 'left', march.t > 7, () => fromSide(g, 5, -1));
      once(march, 'chat', march.t > 21, () => chat(g, 'townChat2', march.part));
      once(march, 'hounds', march.t > 13, () => hounds(g, 4, side()));
      once(march, 'ram', march.t > 18, () => sendRam(g));
      trickle(g, march, dt, 7, 6, () => fromSide(g, 4, side()));
      return goTo('holdOut', TOWN.squareZ, { dawn: Math.min(1, march.t / 34) });
    },
    done: (g, march) => march.t > 34 && !count(g, 'sniper') && !count(g, 'ram') && reached(g, TOWN.squareZ + 12),
  },
  {
    enter: g => tell(g, 'townWall', 4.4),
    step(g, march) {
      once(march, 'sniper', !!g.sappers, () => snipersAt(g, [window(1, -2004)]));
      return sapperGoal(g, g.walls[1]);
    },
    done: g => opened(g, 1) && !g.blowing,
  },
  {
    enter(g) {
      tell(g, 'townBell', 4.6);
      snipersAt(g, [window(1, -2040), window(-1, -2046), window(1, -2054)]);
      fromSide(g, 4, -1);
    },
    step(g, march, dt) {
      once(march, 'hounds', march.t > 6, () => hounds(g, 4));
      once(march, 'ram', march.t > 12, () => sendRam(g));
      trickle(g, march, dt, 8, 5, () => fromSide(g, 4, side()));
      return goTo('snipers', -2044, { targets: count(g, 'sniper') });
    },
    done: g => !count(g, 'sniper') && !count(g, 'ram') && reached(g, -2034),
  },
  {
    enter(g) {
      tell(g, 'townTanks', 4.2);
      spawnEnemy(g, 'tank', -5, -2078, { stop: -2060, cd: 2.6 });
    },
    step(g, march, dt) {
      once(march, 'second', march.t > 10, () => spawnEnemy(g, 'tank', 6, -2084, { stop: -2068, cd: 3 }));
      trickle(g, march, dt, 9, 4, () => fromSide(g, 4, side()));
      const tank = g.enemies.find(e => e.kind === 'tank');
      return tank ? { key: 'tank', x: tank.x, z: tank.z, need: 50 } : goTo('march', ROUTES.town.endZ + 4);
    },
    done: (g, march) => march.t > 11 && !count(g, 'tank') && reached(g, ROUTES.town.endZ + 12),
  },
];

// 5. The station: blow the gate, stop the armoured train, and take its three guns one by one with their own shells.
const station: Leg[] = [
  {
    enter(g) {
      tell(g, 'stationStart', 4.4);
      fromAhead(g, 6);
      spawnEnemy(g, 'nest', -9, -2441, { offset: 1, range: 70 });
    },
    step(g, march, dt) {
      once(march, 'chat', march.t > 4.5, () => chat(g, 'stationChat1', march.part));
      once(march, 'hounds', march.t > 7, () => hounds(g, 3));
      trickle(g, march, dt, 7, 5, () => fromAhead(g, 4));
      return goTo('march', -2424);
    },
    done: g => reached(g, -2420),
  },
  {
    enter: g => tell(g, 'stationGate', 4.4),
    step: g => sapperGoal(g, g.walls[0]),
    done: g => opened(g, 0) && !g.blowing,
  },
  {
    enter(g, march) {
      tell(g, 'stationTrain', 5);
      STATION.trainZ.forEach((z, i) => addCannon(march, 'car', { x: STATION.railX, y: 5, z }, i === 1 ? 2 : 1));
    },
    step(g, march, dt) {
      once(march, 'chat', march.t > 12, () => chat(g, 'stationChat2', march.part));
      once(march, 'left', march.t > 6, () => fromSide(g, 4, -1));
      once(march, 'ram', march.t > 20, () => sendRam(g));
      trickle(g, march, dt, 8, 5, () => fromSide(g, 4, march.t % 2 < 1 ? 1 : -1, 10));
      return cannonGoal(g, march);
    },
    done: g => !liveCannons(g).length,
  },
  {
    enter(g) {
      tell(g, 'stationEngine', 4.6);
      fromAhead(g, 6);
      sendRam(g);
    },
    step(g, march, dt) {
      once(march, 'hounds', march.t > 8, () => hounds(g, 4));
      trickle(g, march, dt, 7, 6, () => fromAhead(g, 5));
      return wallGoal(g.walls[1], 'engine');
    },
    done: g => opened(g, 1),
  },
  {
    enter(g) {
      tell(g, 'stationShed', 4.6);
      spawnEnemy(g, 'tank', 3, ROUTES.station.endZ - 22, { stop: ROUTES.station.endZ - 6, cd: 3 });
      fromSide(g, 5, -1);
    },
    step(g, march, dt) {
      once(march, 'right', march.t > 8, () => fromSide(g, 4, 1));
      trickle(g, march, dt, 8, 5, () => fromAhead(g, 4));
      const tank = g.enemies.find(e => e.kind === 'tank');
      return tank ? { key: 'tank', x: tank.x, z: tank.z, need: 50 } : goTo('march', ROUTES.station.endZ + 4);
    },
    done: g => !count(g, 'tank'),
  },
];

const roof = (s: number, z: number): [number, number, number] => [s * 17, z, 8];
// 6. The capital: everything once more, up the avenue to the palace.
const capital: Leg[] = [
  {
    enter(g) {
      tell(g, 'capitalStart', 5);
      fromAhead(g, 7);
      snipersAt(g, [roof(1, -2936)]);
    },
    step(g, march, dt) {
      once(march, 'chat', march.t > 5, () => {
        chat(g, 'capitalChat1', march.part);
        say(g, 'sergeant', 'capitalNotebook', 3.6);
      });
      once(march, 'second', march.t > 9, () => snipersAt(g, [roof(-1, -2940)]));
      once(march, 'hounds', march.t > 12, () => hounds(g, 3));
      trickle(g, march, dt, 7, 5, () => fromAhead(g, 4));
      return wallGoal(g.walls[0]);
    },
    done: g => opened(g, 0),
  },
  {
    enter(g) {
      tell(g, 'capitalAvenue', 4.2);
      spawnEnemy(g, 'tank', 4, -2990, { stop: -2976, cd: 2.4 });
      fromSide(g, 4, -1);
    },
    step(g, march, dt) {
      once(march, 'ram', march.t > 9, () => sendRam(g));
      const tank = g.enemies.find(e => e.kind === 'tank');
      if (!tank) return sapperGoal(g, g.walls[1]);
      trickle(g, march, dt, 8, 5, () => fromSide(g, 4, side()));
      return { key: 'tank', x: tank.x, z: tank.z, need: 50 };
    },
    done: g => opened(g, 1) && !g.blowing,
  },
  {
    enter(g) {
      tell(g, 'capitalPlaza', 4.6);
      fromSide(g, 5, 1);
      fromSide(g, 5, -1);
    },
    step(g, march, dt) {
      once(march, 'chat', march.t > 28, () => chat(g, 'capitalChat2', march.part));
      once(march, 'rams', march.t > 8, () => sendRam(g));
      once(march, 'snipers', march.t > 12, () => snipersAt(g, [roof(1, -3044), roof(-1, -3048)]));
      once(march, 'hounds', march.t > 18, () => hounds(g, 5));
      once(march, 'ram2', march.t > 23, () => sendRam(g));
      trickle(g, march, dt, 6, 7, () => fromAhead(g, 5));
      return goTo('holdOut', CAPITAL.plazaZ, { dawn: Math.min(1, march.t / 38) });
    },
    done: (g, march) => march.t > 38 && !count(g, 'ram') && !count(g, 'sniper') && reached(g, CAPITAL.plazaZ + 14),
  },
  {
    enter(g, march) {
      tell(g, 'capitalGuns', 5);
      for (const s of [-1, 1])
        addCannon(march, 'palace', { x: s * CAPITAL.gunX, y: CAPITAL.gunY, z: CAPITAL.gateZ - 2 }, 2);
    },
    step(g, march, dt) {
      once(march, 'hounds', march.t > 14, () => hounds(g, 4));
      trickle(g, march, dt, 8, 5, () => fromAhead(g, 4));
      return cannonGoal(g, march);
    },
    done: g => !liveCannons(g).length,
  },
  {
    enter(g) {
      blowIn(g, g.walls[2]); // their last shell went into the gate
      tell(g, 'capitalGate', 5);
      fromAhead(g, 6);
      spawnEnemy(g, 'ram', 0, CAPITAL.gateZ - 18);
      g.emit('ram', null);
    },
    step(g, march, dt) {
      trickle(g, march, dt, 5, 5, () => fromAhead(g, 4));
      return goTo('palace', ROUTES.capital.endZ);
    },
    done: g => reached(g, ROUTES.capital.endZ + 5),
  },
];
export const LEGS: Record<MarchId, Leg[]> = { bridge, town, station, capital };
export const LORRIES: Record<MarchId, number> = { bridge: 3, town: 0, station: 0, capital: 0 };
