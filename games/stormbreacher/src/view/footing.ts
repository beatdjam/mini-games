// Where the ground is seen under a boot. The rules ask groundY; the picture has flat triangles between points of it
// (world/ground.ts), which lie some centimetres off in between. Feet have to meet what is drawn.
import { STRETCHER, STRETCHERS } from '../data/field.ts';
import { BRIDGE, ROUTES } from '../data/routes.ts';
import { footY, groundY, onDeck } from '../logic/terrain.ts';
import { ABUTMENT_Y } from './world/bridge.ts';

// The planes of world/ground.ts (m, cells); test/unit/footing.test.ts holds the two together.
interface Plane {
  width: number;
  length: number;
  cellsX: number;
  cellsZ: number;
  z: number;
}
const middle = (id: keyof typeof ROUTES): number => (ROUTES[id].startZ + ROUTES[id].endZ) / 2;
const march = (id: keyof typeof ROUTES, width: number): Plane => ({
  width,
  length: 330,
  cellsX: 50,
  cellsZ: 110,
  z: middle(id),
});
const PLANES: Plane[] = [
  { width: 150, length: 310, cellsX: 150, cellsZ: 310, z: -120 },
  { width: 190, length: 170, cellsX: 160, cellsZ: 144, z: -640 },
  { width: 130, length: 190, cellsX: 65, cellsZ: 95, z: -1040 },
  march('bridge', 200),
  march('town', 150),
  march('station', 150),
  march('capital', 150),
];
// the heights at the corners of the cells, each worked out when somebody first steps there
const corners = PLANES.map(p => new Float32Array((p.cellsX + 1) * (p.cellsZ + 1)).fill(NaN));
const UNDER_DECK = Infinity; // the ground is pulled down below the bridge

function cornerY(plane: number, ix: number, iz: number): number {
  const p = PLANES[plane];
  const at = iz * (p.cellsX + 1) + ix;
  const known = corners[plane][at];
  if (!Number.isNaN(known)) return known;
  const x = -p.width / 2 + (ix * p.width) / p.cellsX;
  const z = p.z - p.length / 2 + (iz * p.length) / p.cellsZ;
  const y = onDeck(x, z) ? UNDER_DECK : groundY(x, z);
  corners[plane][at] = y;
  return y;
}
const ASHORE = -1; // north of this z the landing craft's deck is behind them
export function seenFootY(x: number, z: number): number {
  const plane = PLANES.findIndex(p => Math.abs(x) < p.width / 2 && Math.abs(z - p.z) < p.length / 2);
  if (plane < 0 || z > ASHORE || onDeck(x, z)) return footY(x, z); // built decks are where the rules have them
  const p = PLANES[plane];
  const u = ((x + p.width / 2) * p.cellsX) / p.width;
  const v = ((z - p.z + p.length / 2) * p.cellsZ) / p.length;
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const fx = u - ix;
  const fz = v - iz;
  // each cell is cut from its near-left corner to its far-right one
  const right = cornerY(plane, ix + 1, iz);
  const left = cornerY(plane, ix, iz + 1);
  const y =
    fx + fz < 1
      ? cornerY(plane, ix, iz) * (1 - fx - fz) + right * fx + left * fz
      : cornerY(plane, ix + 1, iz + 1) * (fx + fz - 1) + left * (1 - fx) + right * (1 - fz);
  return Number.isFinite(y) ? y : footY(x, z);
}
const LAID = 0.1; // the stretchers' boards over the ground (m)
// Where a man lies or stands: on a stretcher of the church, or on the ground.
export function restY(x: number, z: number): number {
  const y = seenFootY(x, z);
  const inland = Math.max(z - BRIDGE.nearZ, BRIDGE.farZ - z);
  if (inland >= 0 && inland < BRIDGE.abutment && Math.abs(x) < BRIDGE.deckHalf) return y + ABUTMENT_Y;
  const { halfX, halfZ } = STRETCHER;
  return STRETCHERS.some(s => Math.abs(x - s.x) < halfX && Math.abs(z - s.z) < halfZ) ? y + LAID : y;
}
