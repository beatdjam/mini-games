// The boss of M1, the coastal battery (SB-200): the machine guns of its main guns and the shutter that guards the
// magazine. Every value here is provisional. The secondary guns' barrage is in data/hazards.ts (BARRAGES.battery).

import { FORTRESS_GUN_FLAG } from './missions/m1.ts';
import type { SectorId } from './sectors.ts';

// The wave of the mission's script (data/missions/m1.ts) after which the battery fires at the mech.
export const BATTERY_WAVE = 'battery';

// The machine gun each main gun (a target of kind `gun`) fires at the mech while it stands.
export const GUN_TUNE = {
  range: 90, // the mech this near the gun, on the ground (m), is in reach
  interval: 1.2, // the seconds between one shot and the next
  damage: 3, // what one shot takes off the mech's armour
  bulletSpeed: 200, // m/s
  spread: 4, // the shot's drift from its aim (deg)
  muzzle: 0.7, // the height a shot leaves at, as a share of the gun's height
  muzzleGap: 0.3, // how far in front of the gun's box (toward the land) a shot starts (m)
};

// An armour plate in front of a target: its shots do the target no harm until every target in `opensWhen` is down.
export interface ShutterDef {
  target: string; // the id of the target the shutter guards
  opensWhen: readonly string[]; // the ids of the targets that open it, all down
  opensOnFlag?: string; // the script's flag that opens it too (SB-2051); left out means no flag is needed. A shutter with
  // one hides its target from the aim and turns a shot away as armour does
  opensOnFront?: SectorId; // the sector that has to be the front too (SB-2394); left out means the targets alone open it
  w: number; // the plate's width along x (m)
  h: number; // its height (m)
  d: number; // its thickness along z (m)
  gap: number; // how far it stands in front of the target's box, toward the sea (m)
}

export const M1_SHUTTERS: readonly ShutterDef[] = [
  {
    target: 'magazine',
    opensWhen: ['main-gun-1', 'main-gun-2'],
    opensOnFront: 'magazine',
    w: 10,
    h: 8,
    d: 1.5,
    gap: 0.5,
  },
  // the fortress nest sleeps behind its plate until the script wakes it (SB-2051); the plate is as wide and as tall as its box
  { target: 'fortress-gun', opensWhen: [], opensOnFlag: FORTRESS_GUN_FLAG, w: 16, h: 10, d: 1, gap: 0.05 },
];

// The infantry's assault on the magazine once both main guns are down (SB-2312): they run to its seaward door, set a
// charge inside, and run back out to the sea side. When enough charges are set the fuse burns, then the magazine blows.
// The counterattack presses the line until the fuse ends. 仮。遊んで直す.
export const MAGAZINE_ASSAULT_TUNE = {
  doorX: 0, // the point in front of the magazine's seaward face (m)
  doorZ: -244,
  runMul: 1.4, // how many times their walking speed the soldiers run (×)
  enterRange: 2, // a soldier this near the door goes in to set a charge (m)
  insideMax: 2, // the soldiers that may be inside at once (人; 仮)
  waitGap: 0.8, // how far outside enterRange the others wait while the inside is full (m; 仮)
  plantSec: 3, // how long a soldier stays inside to set one charge (s; 仮)
  exitBack: 25, // how far seaward from the door a soldier runs back out (m)
  need: 10, // the charges that have to be set to light the fuse (count)
  fuseSec: 6, // how long the fuse burns after the last charge (s)
  blastRadius: 12, // the blast that takes the soldiers still this near the door (m)
  intervalMul: 0.5, // the magazine's trickle interval while the assault runs (×)
  extraBudget: 10, // extra enemies the magazine's trickle may put out while the assault runs
} as const;
