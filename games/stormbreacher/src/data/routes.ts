// The four marches after the church: where each one runs, and the lines across it. All of them go north (-z) along
// x = 0, one after another in the same world, far enough apart that none is seen from the next.
import type { WallDef } from './field.ts';

export type MarchId = 'bridge' | 'town' | 'station' | 'capital';
export interface RouteDef {
  startZ: number; // the mech begins here
  endZ: number; // the last place it may reach
  half: number; // metres to each side it may go
  walls: WallDef[];
}
// The bridge: a deck 20 m wide over a river. The banks are at startZ and at BRIDGE_FAR_Z.
export const BRIDGE = {
  nearZ: -1412,
  farZ: -1562,
  deckHalf: 10,
  waterY: -5,
  abutment: 3.4, // the stone at both ends of the deck reaches this far inland (m)
  boatX: 30,
  boatZ: -1552,
  bargeX: 22,
  bargeLift: 6.2,
};
// The town: one broad street, house fronts on both sides, a square in the middle.
export const TOWN = { frontX: 13, squareZ: -1976, squareHalf: 24, windowY: 5.2 };
// The station: a platform on the left, rails on the right where the armoured train comes in.
export const STATION = { railX: 20, trainZ: [-2470, -2488, -2506], platformX: -15 };
// The capital: an avenue up to the palace; its two great guns stand on the wings.
export const CAPITAL = { gateZ: -3082, gunX: 15, gunY: 11, plazaZ: -3040 };

const LOW = 2.2; // a barricade: shots pass over it (logic/walls.ts)
const across = (z: number, height: number, opens: WallDef['opens'], need: number, half = 5): WallDef => ({
  z,
  height,
  opens,
  parts: [{ x0: -half, x1: half, need }],
});
export const ROUTES: Record<MarchId, RouteDef> = {
  bridge: {
    startZ: -1398,
    endZ: -1598,
    half: 9.5,
    walls: [across(-1454, LOW, 'charge', 30), across(-1510, LOW, 'charge', 45)],
  },
  town: {
    startZ: -1900,
    endZ: -2084,
    half: 11.5,
    walls: [across(-1950, LOW, 'charge', 35), across(-2018, 8, 'sappers', 60)],
  },
  station: {
    startZ: -2400,
    endZ: -2552,
    half: 14,
    walls: [across(-2448, 6, 'sappers', 60), across(-2530, LOW, 'charge', 55, 6)],
  },
  capital: {
    startZ: -2900,
    endZ: -3112,
    half: 15,
    walls: [
      across(-2948, LOW, 'charge', 40),
      across(-3000, 8, 'sappers', 60),
      across(CAPITAL.gateZ, 16, 'shell', 60, 7),
    ],
  },
};
export const MARCH_IDS: MarchId[] = ['bridge', 'town', 'station', 'capital'];
// In the picture every wall has its own number: 0..4 are the beach's and the drill's (view/world.ts).
const FIRST_WALL_ID = 5;
export function wallIdOf(march: MarchId, index: number): number {
  let id = FIRST_WALL_ID + index;
  for (const other of MARCH_IDS) {
    if (other === march) return id;
    id += ROUTES[other].walls.length;
  }
  return id;
}
