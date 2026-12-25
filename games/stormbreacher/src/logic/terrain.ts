// The height of the ground. Two places share one world: the beach (z 10 → -236) and the church (around CHURCH_Z).
import { createRng } from '@engine/core/index.ts';
import { CHURCH_Z, DRILL, FIELD_HALF } from '../data/field.ts';
import { BRIDGE } from '../data/routes.ts';
import { clamp, fbm, lerp, noise, smooth } from './math.ts';

interface Crater {
  x: number;
  z: number;
  r: number;
  depth: number;
}
// north of this line the ground is the church's
const CHURCH_FROM_Z = -450;
const DRILL_FROM_Z = -800;
const MARCHES_FROM_Z = -1240;

// the order of the draws is the shape of the ground: do not reorder
const beachCraters: Crater[] = [];
const beachRng = createRng(11);
for (let i = 0; i < 46; i++) {
  const x = (beachRng.next() - 0.5) * 60;
  const z = -8 - beachRng.next() * 220;
  const r = 2 + beachRng.next() * 3.4;
  beachCraters.push({ x, z, r, depth: 0.35 + beachRng.next() * 0.6 });
}
const churchCraters: Crater[] = [];
const churchRng = createRng(31);
for (let i = 0; i < 26; i++) {
  const angle = (churchRng.next() - 0.5) * 2.6;
  const far = 17 + churchRng.next() * 34;
  const r = 1.8 + churchRng.next() * 3;
  churchCraters.push({ x: Math.sin(angle) * far, z: -Math.cos(angle) * far, r, depth: 0.3 + churchRng.next() * 0.5 });
}

function churchY(x: number, z: number): number {
  let y =
    (fbm(x * 0.06 + 40, z * 0.06) - 0.5) * 1.5 * smooth(9, 20, Math.hypot(x, z)) +
    (fbm(x * 0.33, z * 0.33) - 0.5) * 0.2;
  for (const c of churchCraters) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.4) y += d < 1 ? -c.depth * (1 - d * d) : c.depth * 0.3 * Math.sin((d - 1) * 7.85);
  }
  const edge = Math.max(Math.abs(x) - 36, -z - 58, z - 24);
  if (edge > 0) y += Math.min(edge * 0.35, 6) * (0.6 + noise(x * 0.1, z * 0.1));
  return y;
}
// the drill yard is nearly flat, with a bank all around
function drillY(x: number, z: number): number {
  const edge = Math.max(Math.abs(x) - 34, z - DRILL.mechZ - 26, DRILL.cannonZ - 22 - z);
  return (fbm(x * 0.2, z * 0.2) - 0.5) * 0.25 + Math.min(Math.max(0, edge) * 0.4, 6);
}
// The streets, the platform and the avenue are paved; the bridge is a deck over the river.
const paved = (x: number, z: number): number => (fbm(x * 0.3, z * 0.3) - 0.5) * 0.16;
export const onDeck = (x: number, z: number): boolean =>
  Math.abs(x) < BRIDGE.deckHalf + 0.6 && z < BRIDGE.nearZ && z > BRIDGE.farZ;
const BANK = 14; // a boat keeps this far from both banks (m)
export const onRiver = (z: number): number => clamp(z, BRIDGE.farZ + BANK, BRIDGE.nearZ - BANK);
function marchY(x: number, z: number): number {
  if (z < -1750) return paved(x, z);
  const { nearZ, farZ, waterY } = BRIDGE;
  if (onDeck(x, z)) return 0;
  // the banks rise out of the water at both ends
  const bank = Math.max(smooth(nearZ - 8, nearZ + 4, z), smooth(farZ + 8, farZ - 4, z));
  const ground = lerp(waterY - 1.5, (fbm(x * 0.12, z * 0.12) - 0.5) * 1.2, bank);
  // the road comes up to the deck on both sides, level with it
  const inland = Math.max(z - nearZ, farZ - z);
  const road = (1 - smooth(5, 18, inland)) * (1 - smooth(BRIDGE.deckHalf + 1, BRIDGE.deckHalf + 6, Math.abs(x)));
  return inland > 0 ? lerp(ground, 0, road) : ground;
}
export function groundY(x: number, z: number): number {
  if (z < MARCHES_FROM_Z) return marchY(x, z);
  if (z < DRILL_FROM_Z) return drillY(x, z);
  if (z < CHURCH_FROM_Z) return churchY(x, z - CHURCH_Z);
  let y = z > -14 ? lerp(0, -2.6, smooth(-14, 22, z)) : 0;
  y += (fbm(x * 0.07 + 9, z * 0.07) - 0.5) * 1.1 + (fbm(x * 0.35, z * 0.35) - 0.5) * 0.22;
  for (const c of beachCraters) {
    const dx = x - c.x;
    const dz = z - c.z;
    const d = Math.sqrt(dx * dx + dz * dz) / c.r;
    if (d < 1.5) y += d < 1 ? -c.depth * (1 - d * d) : c.depth * 0.32 * Math.sin((d - 1) * 6.283);
  }
  const edge = Math.abs(x) - FIELD_HALF - 3;
  if (edge > 0) y += Math.min(edge * 0.55, 9) * (0.7 + noise(x * 0.2, z * 0.12) * 0.7);
  return y;
}
// Where feet stand: the landing craft's deck and its ramp carry them down to the sand.
const DECK_Y = -0.42;
export function footY(x: number, z: number): number {
  const ground = groundY(x, z);
  if (Math.abs(x) >= 4 || z <= -0.8) return ground;
  return Math.max(ground, z > 4.6 ? DECK_Y : lerp(groundY(x, -0.8), DECK_Y, (z + 0.8) / 5.4));
}
