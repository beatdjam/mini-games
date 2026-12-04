// The sectors of M1's front (SB-2210, SB-2280): the beach, the two hedgehog lines and the pillbox line, and on past it
// through the fortress to the magazine. The infantry moves up a sector when the mech has gone in and every enemy of it
// is down, and digs in at the sector's hold line once enough of them have arrived. +z is the sea, so a sector runs from
// its seaZ (the larger z) to its landZ.
import type { EnemyKind } from './enemies.ts';
import { FORTRESS_TUNE } from './fortress.ts';
import { PAYOFF_TUNE } from './payoff.ts';
import { BATTLE_TUNE } from './tune.ts';
import type { TargetKind } from './types.ts';

export type SectorId =
  'beach' | 'line1' | 'line2' | 'pillboxes' | 'cband' | 'gate' | 'yard' | 'plug' | 'field1' | 'field2' | 'magazine';

// A rectangle the trickle may put an enemy in (SB-2282). A sector without one uses TRICKLE_TUNE's band instead.
export interface SpawnZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y?: number; // the height its enemies are put at (m), for a rectangle on a wall's top; left out for the ground
}

// The sea wall's top the cband and gate come out on (SB-2304): landward of the wall's middle by `wallZInset`, clear of
// the gate (x -6..6) and of the fortress nest (x 12..28). They stand on the wall for `perchSec` before they drop, so the
// leap is seen. 仮。遊んで直す.
export const WALL_SPAWN_TUNE = {
  wallZInset: 1.5, // how far landward of the wall's middle their rectangles stand (m)
  depth: 1, // the rectangles' depth along z (m)
  perchSec: 0.6, // how long an enemy stands on the wall's top before it falls (s)
  minMechDist: 12, // how close to the mech a trickle point on the wall's top may be, at least (m); keeps it off the mech's head
} as const;

const WALL_TOP_Z = FORTRESS_TUNE.seaWallZ - WALL_SPAWN_TUNE.wallZInset;
const WALL_TOP_SPAWN: readonly SpawnZone[] = [
  {
    minX: -33,
    maxX: -9,
    minZ: WALL_TOP_Z - WALL_SPAWN_TUNE.depth / 2,
    maxZ: WALL_TOP_Z + WALL_SPAWN_TUNE.depth / 2,
    y: FORTRESS_TUNE.wallH,
  },
  {
    minX: 29,
    maxX: 33,
    minZ: WALL_TOP_Z - WALL_SPAWN_TUNE.depth / 2,
    maxZ: WALL_TOP_Z + WALL_SPAWN_TUNE.depth / 2,
    y: FORTRESS_TUNE.wallH,
  },
  {
    minX: 8,
    maxX: 10,
    minZ: WALL_TOP_Z - WALL_SPAWN_TUNE.depth / 2,
    maxZ: WALL_TOP_Z + WALL_SPAWN_TUNE.depth / 2,
    y: FORTRESS_TUNE.wallH,
  },
];

// A goal of a sector (SB-2283): the sector is not cleared while it stands. A target still has health, a flag is not
// raised yet, or the mid boss is not down.
export type SectorGoal =
  { kind: 'target'; target: TargetKind } | { kind: 'flag'; name: string } | { kind: 'wardenDown' };

export interface Sector {
  id: SectorId;
  seaZ: number; // the sector's sea-side edge (m)
  landZ: number; // the sector's land-side edge (m)
  holdZ: number; // where the infantry waits once the sector is cleared (m)
  need: number; // the soldiers that have to stand at the hold line to secure it (count; SB-2320)
  counter: number; // the enemies of the counterattack that follows the sector's securing (count)
  budget: number; // the enemies the trickle may put out while this sector is the front (count, SB-2230)
  spawn?: readonly SpawnZone[]; // where its trickle comes out, drawn by area (SB-2282); left out for TRICKLE_TUNE's band
  goals?: readonly SectorGoal[]; // what keeps the sector from being cleared besides its enemies (SB-2283)
  trickleOnEntry?: boolean; // whether the trickle waits for the mech to go in before it comes out while the sector is idle (the yard's trap)
  postRange?: { minX: number; maxX: number }; // the x range its soldiers may take posts in; left out for the map's width
}

// The values the sectors run on. Provisional, to be settled by eye in the sortie.
export const SECTOR_TUNE = {
  startHoldZ: 160, // where the infantry waits before the first sector (m), at the water's edge
  lineMargin: 6, // how far seaward of a still-closed defence line the infantry waits (m)
  enterDepth: 6, // how far past a sector's sea-side edge the mech has to go to count as in it (m)
  seaMargin: 10, // how far seaward of a sector's seaZ its enemies still count (m)
  arriveBand: 8, // a soldier this near its hold line has arrived (m)
  surge: PAYOFF_TUNE.surgeAllies, // the infantry a cleared sector asks for from the reserve (soldiers; SB-2320)
  refill: PAYOFF_TUNE.surgeAllies, // the wave a wiped-out line asks for while it is held (soldiers; SB-2320)
  counterEvery: 0.55, // the seconds between one counterattack enemy and the next (s)
  counterBack: 12, // how far inland of a sector's landZ the counterattack comes out (m)
  counterSpread: 60, // half the x spread of the counterattack's points (m)
  weakArrived: 8, // fewer soldiers than this at the hold line make a weak hold (soldiers)
  counterKind: 'grunt' as EnemyKind, // the kind of enemy the counterattack puts out
  postStayShare: 0.5, // the posted soldiers that keep their ground when the line moves on (share; SB-2262)
};

// The sweep of a sector's front (SB-2319, 仮。遊んで直す): the infantry's hold line follows the mech into the front
// sector instead of waiting at the last sector's line until the whole sector is cleared, so the mech clearing it is not
// taken for isolated. The line stays behind the mech and seaward of the seaward-most living enemy.
export const SWEEP_TUNE = {
  behind: 10, // how far seaward (+z) of the mech the hold line may come (m)
  gap: 18, // how far seaward of the seaward-most living enemy in the sector it stops (m)
  wallGap: 0.6, // how far seaward of the fortress sea wall's face the sweep stops when it starts behind it (m)
} as const;

// The last stand that ends field 1 (SB-2361): once the sector is secured, the enemy presses it from the front and both
// flanks for a fixed while. Hold out, and the relief comes up from the reserve and the whole line pushes on. 仮。遊んで直す.
export const HOLD_WAVE = 'hold'; // the wave name of the last stand's enemies (not one of the mission's, so `cleared` never waits on it)

export const HOLD_TUNE = {
  holdSec: 35, // how long the line must hold field 1 before the relief comes (s)
  every: 0.45, // the seconds between one enemy of the last stand's waves (s)
  assaultShare: 0.25, // the share of those enemies that are assaults, the rest grunts (share)
  frontBack: 12, // how far landward of field 1's hold line the front band comes out (m)
  frontDepth: 10, // how far further landward that band runs (m)
  frontSpread: 60, // half the x spread of the front band's points (m)
  sideInset: 6, // how far inside the map's edge the flank bands come out (m)
  sideWidth: 14, // how far in from that edge a flank point may be (m)
  reliefWave: 24, // the soldiers the relief brings from the reserve (soldiers)
  surgeSec: 8, // how long the infantry and the allies run faster after the relief (s)
  surgeMul: 1.8, // how many times their walking speed they keep while the surge lasts
  almostSec: 15, // how long before the relief the "almost there" call goes out (s)
} as const;

// The knock of securing a sector (SB-2310): shorter and softer than a milestone's payoff, so the push reads as one step
// while the line's blast keeps the big moment. The front's trickle holds while the infantry digs in. 仮。遊んで直す.
export const SECURE_TUNE = {
  slowSec: 0.15, // how long the world runs slowly when a sector is secured (s, real time)
  slowScale: 0.5, // the share of time the world keeps while it does (0-1)
  calmSec: 3, // how long the front's trickle is held after a sector is secured (s)
  flashSec: 0.8, // how long the secured sector's band glows on the front gauge (s)
  armor: 30, // the mech's armour a securing gives back, up to MECH_TUNE.armor (仮)
} as const;

// The infantry's support fire (SB-2240): the soldiers at a sector's hold line shoot the nearest enemy in range. The
// factor grows with the number of soldiers who have arrived, and the shooters are capped so a crowd of hundreds does not
// outgun the mech. A hit takes a share of the target's health and suppresses its fire and walk for a moment. Provisional.
export const SUPPORT_TUNE = {
  shooters: 12, // the most soldiers that fire, however many have arrived (soldiers)
  minFactor: 0.35, // the weakest the factor is (share)
  maxFactor: 1.15, // the strongest the factor is (share)
  factorPer: 12, // the arrived soldiers one whole factor is worth (soldiers)
  intervalMin: 1.1, // the shortest wait between one soldier's shots (s)
  intervalMax: 1.7, // the longest wait between one soldier's shots (s)
  range: 57, // how far a soldier's shot reaches (m); the spike's 240 px in the sortie's scale
  damageBase: 0.07, // the share of the target's health a shot takes with no factor
  damagePer: 0.17, // the share the factor adds
  suppressSec: 2.6, // how long a hit enemy is suppressed (s)
  suppressFire: 2.5, // how many times longer the enemy's wait between shots is while suppressed
  suppressMove: 0.55, // how much of its walk speed the enemy keeps while suppressed
};

// The eleven sectors, front to back. The beach's hold sits just seaward of line 1's hedgehogs (z 129..145); the pillbox
// line's is the hold the battle layer waited at before the sectors came (BATTLE_TUNE.holdZ).
export const M1_SECTORS: readonly Sector[] = [
  { id: 'beach', seaZ: 170, landZ: 129, holdZ: 132, need: 6, counter: 9, budget: 24 },
  { id: 'line1', seaZ: 129, landZ: 62, holdZ: 80, need: 6, counter: 12, budget: 36 },
  { id: 'line2', seaZ: 62, landZ: -11, holdZ: BATTLE_TUNE.holdLine2Z, need: 6, counter: 18, budget: 48 },
  {
    id: 'pillboxes',
    seaZ: -11,
    landZ: -40,
    holdZ: BATTLE_TUNE.holdZ,
    need: 6,
    counter: 24,
    budget: 60,
    goals: [{ kind: 'target', target: 'pillbox' }],
  },
  // The latter half, past the pillbox line (SB-2280). The yard, the plug and the magazine have no counterattack of their
  // own: the script's waves stand in for it. 仮。遊んで直す.
  // The sea wall's top above the fortress, so they are seen coming out of the fortress and dropping to the sea. 仮。遊んで直す.
  {
    id: 'cband',
    seaZ: -40,
    landZ: -55,
    holdZ: -47,
    need: 8,
    counter: 12,
    budget: 42,
    spawn: WALL_TOP_SPAWN,
  },
  {
    id: 'gate',
    seaZ: -55,
    landZ: -70,
    holdZ: -60,
    need: 8,
    counter: 18,
    budget: 36,
    spawn: WALL_TOP_SPAWN,
    goals: [{ kind: 'target', target: 'fortressGun' }],
  },
  // The yard's inside, clear of its walls; the cover there is taken out by the rects' check. 仮。遊んで直す.
  {
    id: 'yard',
    seaZ: -70,
    landZ: -100,
    holdZ: -85,
    need: 8,
    counter: 0,
    budget: 18,
    spawn: [{ minX: -26, maxX: 26, minZ: -120, maxZ: -76 }],
    // the yard's walls close its sides: a post outside them could not be reached through the sea gate
    postRange: { minX: -26, maxX: 26 },
    // the trap's waves are the yard's own: no trickle shuts in the yard before the mech has gone in
    trickleOnEntry: true,
    // each wave's own flag: yard-3 can go down while yard-2 still stands at the land gate, outside the yard's band
    goals: [
      { kind: 'flag', name: 'yard-1-clear' },
      { kind: 'flag', name: 'yard-2-clear' },
      { kind: 'flag', name: 'yard-3-clear' },
    ],
  },
  {
    id: 'plug',
    seaZ: -100,
    landZ: -125,
    holdZ: -96,
    need: 8,
    counter: 0,
    budget: 0,
    goals: [{ kind: 'wardenDown' }],
    postRange: { minX: -26, maxX: 26 },
  },
  { id: 'field1', seaZ: -125, landZ: -175, holdZ: -150, need: 10, counter: 18, budget: 54 },
  { id: 'field2', seaZ: -175, landZ: -225, holdZ: -200, need: 10, counter: 24, budget: 60 },
  {
    id: 'magazine',
    seaZ: -225,
    landZ: -255,
    holdZ: -232,
    need: 10,
    counter: 0,
    budget: 36,
    goals: [{ kind: 'target', target: 'gun' }],
  },
];
