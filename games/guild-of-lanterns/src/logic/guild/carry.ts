// The load a dive carries home: every cleared floor adds its money and materials, up to the capacity. A full load
// keeps the rest of the floor's gain behind. Everything here reads the tables and never draws.
import { DIVE_TUNE } from '../../data/dive.ts';
import type { CarryOverflow } from '../dive.ts';

// The load as capacity units: money plus materials at their own weight.
export function diveCarryWeight(money: number, materials: number): number {
  return money + materials * DIVE_TUNE.carryMaterialWeight;
}

// The load a dive shows now, held to the capacity. A floor's gain goes in whole, so the weight alone may never reach the
// capacity: a dive that left a gain behind counts as full.
export function diveCarryAmount(dive: { money: number; materials: number; carryOverflow?: CarryOverflow }): number {
  if (dive.carryOverflow) return DIVE_TUNE.carryCapacity;
  return Math.min(diveCarryWeight(dive.money, dive.materials), DIVE_TUNE.carryCapacity);
}

// Add a cleared floor's gain to the dive's load, or keep it behind when the load has no room for the whole gain.
export function addDiveCarry(
  dive: { money: number; materials: number; carryOverflow?: CarryOverflow },
  money: number,
  materials: number,
): void {
  if (diveCarryWeight(dive.money, dive.materials) + diveCarryWeight(money, materials) <= DIVE_TUNE.carryCapacity) {
    dive.money += money;
    dive.materials += materials;
    return;
  }
  const kept = dive.carryOverflow ?? { money: 0, materials: 0 };
  kept.money += money;
  kept.materials += materials;
  dive.carryOverflow = kept;
}
