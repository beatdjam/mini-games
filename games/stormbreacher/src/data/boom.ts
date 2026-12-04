// The look of an explosion (SB-1340): the fireball, the column of black smoke, the debris it throws and the column of
// sand or water it lifts. Each kind of thing that blows up has its own row; the values are provisional and are meant to
// be settled by eye in #view-boom. view/boom.ts draws them and view/feel.ts takes the shake.
import { CHARGE_TUNE } from './charge.ts';
import { BOOM_COLOR } from './colors.ts';

export type BoomKind = 'small' | 'large' | 'bunkerSmall' | 'bunker' | 'breach' | 'craft' | 'water';

export interface BoomFire {
  radius: number; // how big the flash grows (m)
  life: number; // how long the flash lasts (s)
  color: number; // its colour (0xRRGGBB)
}

export interface BoomSmoke {
  count: number; // the puffs one explosion makes
  rise: number; // how fast a puff climbs (m/s)
  spread: number; // the widest a puff starts from the centre (m)
  size: number; // a puff's size when it appears (m)
  grow: number; // how much bigger it gets by the end (times the size)
  life: number; // how long the column stays (s); single puffs vary around it
  color: number; // a fresh puff's colour (0xRRGGBB)
  fade: number; // the colour a puff takes before it goes (0xRRGGBB)
}

export interface BoomDebris {
  count: number; // the pieces thrown
  speed: number; // how fast a piece flies out (m/s)
  gravity: number; // the downward pull on a piece (m/s^2)
  life: number; // how long a piece flies (s)
  size: number; // a piece's size (m)
  color: number; // its colour (0xRRGGBB)
}

export interface BoomColumn {
  height: number; // how high the sand or water climbs (m)
  radius: number; // how wide its foot is (m)
  life: number; // how long it lasts (s)
  color: number; // its colour (0xRRGGBB)
}

export interface BoomDef {
  fire: BoomFire;
  smoke: BoomSmoke;
  debris: BoomDebris;
  column: BoomColumn;
  shake: number; // the camera's shake at the nearest distance (m)
}

// The pools are fixed so that a frame never makes a mesh: a blast takes a free slot first and only overwrites the oldest
// when its kind's pool is full. The counts are the most of each part that may be on screen at once (sand and water have
// a column pool each, so column is the cap of each of them).
export const BOOM_CAP = {
  fire: 20,
  smoke: 520,
  debris: 560,
  column: 36,
} as const;

// The blasts draw the small differences between a puff and a piece from a generator of their own, seeded here: the look
// must not touch the game's random stream (SPEC §3), and a fixed seed keeps the same sequence of blasts every run.
export const BOOM_SEED = 0x7a1c9e35;

// How a part changes over its life, shared by every kind: where the flash starts to fade, how much speed and bounce a
// piece of debris keeps, and the spread of the values each blast gives its parts. They live here so the drawing makes no
// number up of its own; tune them by the look, not one kind at a time.
export const BOOM_LOOK = {
  fireFadeFrom: 0.5, // the share of the flash's life before it starts shrinking
  debrisBounce: 0.35, // the share of its speed a piece keeps when it bounces
  debrisDrag: 0.6, // the share of its sideways speed a piece keeps per bounce
  columnHold: 0.6, // the share of the column's life it holds its height before falling back
  columnFoot: 0.5, // the share of the radius the column still has at its thinnest
  debrisLift: 0.45, // upward speed added to a piece, as a share of the row's speed
  riseMin: 0.7, // a smoke puff's rise is the row's value times riseMin..riseMin + riseVar
  riseVar: 0.6,
  smokeSizeMin: 0.7, // a puff's size, the same way
  smokeSizeVar: 0.6,
  smokeLifeMin: 0.9, // a puff's life, the same way
  smokeLifeVar: 0.25,
  debrisSpeedMin: 0.35, // a piece's speed, the same way
  debrisSpeedVar: 0.75,
  debrisLifeMin: 0.7, // a piece's life, the same way
  debrisLifeVar: 0.6,
  debrisSizeMin: 0.7, // a piece's size, the same way
  debrisSizeVar: 0.7,
} as const;

// How the shake falls off: a blast at `near` m shakes the camera by the row's `shake`, one at `far` m or farther does
// not shake it at all. The falloff is squared, so a blast a little way off is much gentler than one at the feet.
export const BOOM_SHAKE = { near: 10, far: 90 } as const;

// How high above the face a blast's fire starts (m). The events carry the height of the face a blast stands on, and these
// keep the look each kind had when its fire was drawn at a fixed height over the flat ground.
export const BLAST_LIFT = {
  small: 0.6, // an enemy falls
  large: 0.8, // a shell lands, a mine blows up or a charge goes off
  prop: 0.5, // a prop breaks
} as const;

export const SEA_BLAST_HEIGHT = 0.8; // how high a blast's flash stands over the sea (m); the water column itself sits on SEA_LEVEL

// The height a shell or mine blast's fire starts at: over the sea (past the map's front edge) the flash keeps its old
// height, elsewhere it stands `BLAST_LIFT.large` above the face the event carries.
export function landBlastHeight(water: boolean, faceY: number): number {
  return water ? SEA_BLAST_HEIGHT : faceY + BLAST_LIFT.large;
}

export const BOOM_DEFS: Record<BoomKind, BoomDef> = {
  // an enemy or a prop breaks: enough to read, small enough for a stream of them
  small: {
    fire: { radius: 2.4, life: 0.45, color: BOOM_COLOR.fire },
    smoke: {
      count: 10,
      rise: 1.7,
      spread: 1.5,
      size: 1.1,
      grow: 2.2,
      life: 7,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 18, speed: 9, gravity: 18, life: 1.1, size: 0.14, color: BOOM_COLOR.debris },
    column: { height: 2.8, radius: 1.6, life: 0.9, color: BOOM_COLOR.sand },
    shake: 0.18,
  },
  // a target, a mine or a mortar shell: the blast the player is meant to feel
  large: {
    fire: { radius: 5.4, life: 0.7, color: BOOM_COLOR.fireLarge },
    smoke: {
      count: 34,
      rise: 2.5,
      spread: 3.4,
      size: 1.8,
      grow: 2.8,
      life: 8.5,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 46, speed: 15, gravity: 20, life: 1.7, size: 0.2, color: BOOM_COLOR.debris },
    column: { height: 7.2, radius: 3.6, life: 1.5, color: BOOM_COLOR.sand },
    shake: 0.7,
  },
  // the first bunker goes down: a little more than a plain blast, with the debris and the dust of the wall it loses
  bunkerSmall: {
    fire: { radius: 6.4, life: 0.75, color: BOOM_COLOR.fireLarge },
    smoke: {
      count: 44,
      rise: 2.7,
      spread: 4,
      size: 2,
      grow: 3,
      life: 8.8,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 60, speed: 17, gravity: 20, life: 1.9, size: 0.24, color: BOOM_COLOR.debris },
    column: { height: 8.2, radius: 4.2, life: 1.6, color: BOOM_COLOR.sand },
    shake: 0.8,
  },
  // the second bunker falls: the blast the milestone is built on, with the wall's debris and a column of dust
  bunker: {
    fire: { radius: 8, life: 0.9, color: BOOM_COLOR.fireCraft },
    smoke: {
      count: 72,
      rise: 3.2,
      spread: 5.2,
      size: 2.6,
      grow: 3.2,
      life: 10,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 96, speed: 21, gravity: 22, life: 2.4, size: 0.3, color: BOOM_COLOR.debris },
    column: { height: 11, radius: 5.2, life: 2, color: BOOM_COLOR.sand },
    shake: 0.95,
  },
  // a charge opens a line: the biggest ground blast, its smoke standing long enough to read the hole through it. The flash
  // reaches as far as the charge hurts (CHARGE_TUNE.blastRadius), so what is seen is what hits.
  breach: {
    fire: { radius: CHARGE_TUNE.blastRadius, life: 0.85, color: BOOM_COLOR.fireCraft },
    smoke: {
      count: 80,
      rise: 3.4,
      spread: 6,
      size: 2.5,
      grow: 3.4,
      life: 11,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 104, speed: 20, gravity: 21, life: 2.5, size: 0.28, color: BOOM_COLOR.debris },
    column: { height: 12, radius: 5.6, life: 2.2, color: BOOM_COLOR.sand },
    shake: 0.95,
  },
  // a landing craft blows up: the biggest of them, and the one the opening cutscene leans on
  craft: {
    fire: { radius: 7.4, life: 0.9, color: BOOM_COLOR.fireCraft },
    smoke: {
      count: 58,
      rise: 3,
      spread: 4.8,
      size: 2.4,
      grow: 3,
      life: 9.5,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 72, speed: 18, gravity: 20, life: 2.3, size: 0.24, color: BOOM_COLOR.debris },
    column: { height: 9.4, radius: 5, life: 1.9, color: BOOM_COLOR.sand },
    shake: 1,
  },
  // a shell that falls into the sea: a fireball on the water, spray instead of sand and a paler column
  water: {
    fire: { radius: 3.6, life: 0.55, color: BOOM_COLOR.fireWater },
    smoke: {
      count: 18,
      rise: 2.2,
      spread: 2.8,
      size: 1.6,
      grow: 2.5,
      life: 7.5,
      color: BOOM_COLOR.smoke,
      fade: BOOM_COLOR.smokeFade,
    },
    debris: { count: 22, speed: 11, gravity: 22, life: 1.3, size: 0.16, color: BOOM_COLOR.spray },
    column: { height: 9, radius: 2.4, life: 1.7, color: BOOM_COLOR.water },
    shake: 0.4,
  },
};

// The camera's shake a blast `distance` m away asks for (m). The row's `shake` is at `BOOM_SHAKE.near`; it falls to
// nothing at `BOOM_SHAKE.far`.
export function boomShakeAt(kind: BoomKind, distance: number): number {
  const span = Math.max(1, BOOM_SHAKE.far - BOOM_SHAKE.near);
  const k = Math.max(0, Math.min(1, (BOOM_SHAKE.far - distance) / span));
  return BOOM_DEFS[kind].shake * k * k;
}
