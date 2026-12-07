// The allied mech of the mission script (SB-170, 仮): the ones that run beside the player's mech and fire at the enemy.
// The ways they run are in the mission (data/missions/m1.ts); the colours and the parts are in colors.ts and
// mechProto.ts.
import type { EnemyKind } from './enemies.ts';
import type { FlashKind } from './gunfire.ts';
import type { AllyDownBy } from './types.ts';

export const ALLY_TUNE = {
  speed: 9, // how fast it runs along its way (m/s)
  // SB-2044: an ally that has fallen behind the player's mech runs faster until it is back with it. Behind means on the
  // sea side of the mech by more than catchGap; the speed rises from speed to speed x catchMul over catchRamp.
  catchGap: 20, // 仮 (40 before SB-2333): it starts to hurry when it is this far from the mech and behind it (m)
  catchRamp: 20, // and runs at the full catchMul this much farther out (m)
  catchMul: 3, // 仮 (2 before SB-2333): how many times `speed` it runs at the full catch-up
  // SB-2305 (仮): an ally that has run out its way walks on to the infantry's waiting line while the line is landward of
  // it. It stops just seaward of the line, each ally at its own x, and goes on again when the line moves on.
  followGap: 12, // how far landward of the ally the waiting line has to be for it to walk on (m)
  followBack: 6, // how far seaward of the waiting line it stops (m)
  followSlots: {
    // the cover mechs hold the middle of the line, the others step out by 7 m (m; 仮)
    'cover-b1': -14,
    'cover-b2': 0,
    'cover-b3': 14,
    buddy: -21,
    gunner: 21,
  } as Readonly<Record<string, number>>,
  height: 3.4, // its height (m); the player's mech is MECH_TUNE.height
  fireEvery: 0.35, // seconds between two of its tracers (s)
  fireHeight: 2.2, // the height a tracer leaves from above the feet (m)
  fireAhead: 1.6, // how far ahead of the feet a tracer starts (m)
  tracerSpeed: 80, // how fast the tracer flies (m/s)
  tracerSpread: 6, // how far a tracer's aim is scattered sideways and up when no enemy is near (m/s of its velocity)
  engageRange: 70, // how far an ally looks for an enemy to shoot at (m)
  aimSpreadDeg: 1.5, // how far an ally's tracer is scattered around its aim (deg)
  wreckTilt: 1.35, // how far the wreck lies over (rad)
  callAt: 0.5, // 仮: the share of its full health below which it first calls that it is hit (0-1)
  groundRadius: 0.5, // the radius of its feet handed to groundAt (m)
  maxGround: 6.5, // the highest ground it may step up onto (m); the seawall is 6 m
  fallSpeed: 20, // how fast it drops when the ground below it is lower (m/s)
};

// How an ally falls (SB-2415, 仮): its running model tips over to the wreck's tilt and sinks this long before the wreck
// takes its place, and a small blast marks the start of the fall.
export const ALLY_FALL = {
  sec: 0.6, // how long the fall takes, from standing to the wreck's tilt (s)
  sink: 0.5, // how far the running model sinks as it goes over (m)
};

// The ways an ally may fall (`by` of the script's `allyFall` action and of an enemy's shot). 'gun' is the enemy fire's;
// the others are for scripts.
export const ALLY_DOWN_BYS: readonly AllyDownBy[] = ['mortar', 'gun', 'shell'];

// The allies' two types (SB-2082), the three views' sniper and scout. Each mech gets one, so a squad reads as a mix of
// a long rifle and a radar rather than five of one machine. The numbers are provisional.
export const ALLY_KIT_IDS = ['sniper', 'scout'] as const;
export type AllyKit = (typeof ALLY_KIT_IDS)[number];
export const ALLY_KITS: Record<string, AllyKit> = {
  buddy: 'scout',
  'cover-b1': 'sniper',
  'cover-b2': 'sniper',
  'cover-b3': 'scout',
  gunner: 'sniper',
};

// The type a mech wears. An ally the mission has not named takes the sniper's, so a new one still builds.
export function allyKitOf(id: string): AllyKit {
  return ALLY_KITS[id] ?? 'sniper';
}

// The allies' calls on the radio about their own health (SB-2303), the language key by kit: `hurt` the first time its
// health falls below ALLY_TUNE.callAt of its full health, and `down` when it falls. Shared by the kit, not kept per mech.
export const ALLY_CALL_LINES: Record<AllyKit, { hurt: string; down: string }> = {
  sniper: { hurt: 'm1.ally-hurt.sniper', down: 'm1.ally-down.sniper' },
  scout: { hurt: 'm1.ally-hurt.scout', down: 'm1.ally-down.scout' },
};

// The allies' health (SB-2302, 仮): each kit's full health. A sniper lasts longer than a scout, both above the player's
// 200 armour. These are provisional.
export const ALLY_HP_TUNE: Record<AllyKit, number> = {
  sniper: 270,
  scout: 210,
};

// The allies' fire that tells (SB-2301, 仮): each standing ally shoots the nearest enemy the infantry's support fire would
// pick, within its kit's range, at its kit's pace, and a hit takes a share of the enemy's health and suppresses it the
// way an infantry shot does. A sniper reaches far, fires slowly and hits hard; a scout is short-ranged and light. The
// tracer's look follows the shot: the sniper's is faster and drawn as a thicker line (more parallel tracers), the scout's
// is the one the allies showed before. The values are provisional.
export interface AllyFireTune {
  range: number; // how far the kit's shot reaches (m)
  every: number; // seconds between two of its shots (s)
  share: number; // the share of the target's full health one shot takes (0-1)
  tracerSpeed: number; // how fast the tracer flies (m/s)
  tracerLines: number; // how many parallel tracers a shot draws; 2 reads as thicker (lines)
  tracerGap: number; // how far the parallel tracers stand apart (m)
  flash: FlashKind; // the muzzle flash the shot draws (SB-2415)
}

export const ALLY_FIRE_TUNE: Record<AllyKit, AllyFireTune> = {
  sniper: { range: 85, every: 2.4, share: 0.35, tracerSpeed: 150, tracerLines: 2, tracerGap: 0.14, flash: 'heavyGun' },
  scout: { range: 55, every: 0.8, share: 0.08, tracerSpeed: 80, tracerLines: 1, tracerGap: 0, flash: 'autocannon' },
};

// The enemies' fire at the allies (SB-2302, 仮): the share of the shots that did not go at the infantry which now go at
// the nearest standing ally in reach, the chance such a shot hits, and what a hit of each enemy's kind takes off the
// ally's health. The damage starts at the infantry's `INFANTRY_TUNE.shotDamage`, so a grunt needs a dozen or more hits.
// The values are provisional.
export interface AllyHitTune {
  allyShare: number; // the share of the shots left after the infantry's that go at an ally (0-1)
  allyHitChance: number; // the chance that one such shot hits (0-1)
  allyShotDamage: Record<Exclude<EnemyKind, 'warden'>, number>; // the health one hit takes, by the enemy's kind
}

export const ALLY_HIT_TUNE: AllyHitTune = {
  allyShare: 0.3,
  allyHitChance: 0.5,
  allyShotDamage: {
    grunt: 7, // 仮
    assault: 5, // 仮
    heavy: 28, // 仮
    emplacement: 5, // 仮
  },
};

export type AllyShape = 'run' | 'wreck';

// The allies' support fire made visible (SB-2024). While a `suppress` window runs, tracers fly at the silenced nests
// from the nearest ally, or from out at sea when none is in range, with a spark and dust where they land; a puff of
// smoke sits over each silenced nest. Only a look: the nests' quiet is the `suppress` action's own seconds. The values
// are provisional.
export const COVER_TUNE = {
  fireEvery: 0.1, // seconds between one tracer and the next, taken nest by nest in turn (s)
  allyRange: 110, // an ally within this many metres of the nest fires from where it stands (m)
  seaDist: 70, // otherwise the tracer comes from this far seaward (+z) of the nest (m)
  seaLanes: 3, // the sea tracers come from this many places across: left, middle and right of the nest
  seaSpread: 25, // and from this far to either side (m)
  fromHeight: 2.2, // the height a tracer leaves from over the ground (m)
  hitHeight: 0.6, // the fraction of the nest's height a tracer lands at (0-1)
  speed: 150, // how fast the tracer flies (m/s)
  smokeSize: 1.9, // the smoke over a silenced nest (m)
  smokeLift: 2.6, // how far above the nest's feet the smoke floats (m)
  warnBefore: 2, // the radio line that the rounds run short comes this many seconds before the window ends (s)
  endLine: 'm1.line2-ammo', // its language key
  endCallout: 'm1.callout.line2-ammo', // the short order near the aim that goes with it (SB-2028)
};
