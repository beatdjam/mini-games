// The numbers that decide how a dive feels. Lengths in metres, times in seconds, angles in radians.
import type { AmmoId, FoeKind, KindId, Lesson } from './ids.ts';

export const STEP = 1 / 60; // the fixed step of the rules

export const BODY = {
  r: 0.3, // the player's and the shades' half width
  tall: 1.65,
  eye: 1.5,
  eyeDown: 0.95, // crouched
  stepUp: 0.5, // a floor this much higher or lower can be stepped onto
};

export const MOVE = {
  walk: 2.6,
  sprint: 4.8,
  crouch: 1.4,
  back: 0.82, // walking backwards or sideways, of the speed forward
  aimed: 0.7, // with the sights up
  busy: 0.55, // while reloading or bandaging
  accel: 14, // 1/s: how fast the speed follows the stick
  downSec: 0.25, // to crouch
  aimSec: 0.2,
  pitchMax: 1.4,
  hp: 100,
  bandages: 2,
  heal: 45,
  healSec: 2.5,
  staggerSec: 0.5, // after the anomaly's blow
  pushDecay: 5, // 1/s
};
// how far a step carries, and how many metres one step is
export const STEPS = { walk: 5, sprint: 13, crouch: 1.5, strideWalk: 0.75, strideSprint: 1.15, strideCrouch: 0.6 };

export const GUN = {
  mag: 30,
  damage: 18,
  every: 0.1, // between two rounds
  reloadSec: 1.6,
  swapSec: 1.1, // to another kind of rounds: the magazine is ready in its pouch
  range: 70,
  loud: 28,
  head: 2, // times the damage
  hip: 0.04, // rad: the stray from the hip
  sights: 0.005,
  moving: 0.03, // added at a full walk (a third of it with the sights up)
  bloom: 0.006, // added by each round...
  bloomMax: 0.03,
  bloomDecay: 0.03, // rad/s
  kickUp: 0.012,
  kickUpAimed: 0.008,
  kickSide: 0.005,
  flashSec: 0.25, // a shot lights the player up for this long
};
export const START_ROUNDS: Record<AmmoId, number> = { ball: 120, salt: 40, iron: 40, paper: 40 };

export const BELL = {
  loud: 18,
  wait: 2.5, // before it can be rung again
  reach: 50, // the answer fades to 0 this far from the true place
  floor: 8, // m: what a floor between counts for
  apart: 14, // a ring nearer than this to an earlier one tells nothing new
  slack: 12, // a place is ruled out when its distance differs from the answer's by more than this
  at: 6, // this near to a place the answer is always sure
};

export interface FoeTune {
  hp: number;
  speed: number;
  r: number;
  tall: number;
  head: number; // the head's radius
  reach: number; // begins its blow this near
  touch: number; // the blow lands within this
  wind: number; // s before the blow
  strike: number; // s of the blow
  rest: number; // s before the next one
  damage: number;
  lunge: number; // m/s while it strikes
  reelAt: number; // damage in REEL.within that makes it reel
}
export const FOE_TUNE: Record<FoeKind, FoeTune> = {
  shade: {
    hp: 60,
    speed: 2,
    r: 0.34,
    tall: 1.7,
    head: 0.17,
    reach: 2,
    touch: 2.4,
    wind: 0.5,
    strike: 0.25,
    rest: 1.2,
    damage: 15,
    lunge: 1.5,
    reelAt: 40,
  },
  crawler: {
    hp: 35,
    speed: 3.7,
    r: 0.4,
    tall: 0.65,
    head: 0.17,
    reach: 3,
    touch: 1,
    wind: 0.4,
    strike: 0.4,
    rest: 1.5,
    damage: 12,
    lunge: 7.5,
    reelAt: 20,
  },
  veil: {
    hp: 120,
    speed: 1.2,
    r: 0.45,
    tall: 1.85,
    head: 0.18,
    reach: 2,
    touch: 2.4,
    wind: 0.7,
    strike: 0.3,
    rest: 1.6,
    damage: 20,
    lunge: 1,
    reelAt: 90,
  },
};
export const FOE = {
  max: 8,
  riseSec: 1.1,
  reelSec: 0.7,
  reelWithin: 0.7,
  cry: 14, // m: how far a shade that falls is heard
  deadSec: 1.6, // the ash is still there
  sight: 16, // sees the player this far off, in the light or with the torch on
  sightDark: 7,
  sightDown: 0.7, // times that when the player crouches
  memory: 7, // s it goes on after losing the player
  lookEvery: 0.15,
  clothFront: 0.2, // the veil's cloth lets through this share of a round from the front
  clothCone: 1.1, // rad to each side of its front that the cloth covers
  tearIron: 0.2, // of the cloth, a round
  tearOther: 0.04, // a magazine tears it all
};

export const TAINT = {
  perSec: 0.01, // time alone does next to nothing: whoever is lost loses nothing by it
  // shared out over the clues that the lesson asks for
  clues: { 1: 30, 2: 40, 3: 48 } satisfies Record<Lesson, number>,
  shot: 0.07,
  levels: [30, 65],
  bell: 1,
  relic: 2,
  wrong: 20,
  blow: 4, // the anomaly touched the player
  altar: 35, // setting the altar raises it at least to this
};

// How many shades there may be and how soon the next one rises, by the level of the taint
// The second lesson shows the first veil alone and from afar; the first one has none
export const VEIL = { chance: 0.4, near: 12, far: 28, alone: 25 }; // chance: of a rising; alone: s nothing else rises
export const DIRECTOR = {
  want: [1, 3, 5],
  every: [32, 17, 10],
  breath: 0.5, // of `every`: the least time between a shade falling and the next one
  // how many may rise, by the level, before the player gets on (a clue, a relic, the altar); after that they are rare
  budget: [2, 3, 5],
  rare: 4, // times `every`
  first: 15, // the first one rises this long after the start
  // more of them once the altar stands, and more once the chant has begun; by the lesson
  onAltar: { 1: 0, 2: 1, 3: 1 } satisfies Record<Lesson, number>,
  onChant: { 1: 1, 2: 2, 3: 2 } satisfies Record<Lesson, number>,
  chantEvery: { 1: 12, 2: 7, 3: 6 } satisfies Record<Lesson, number>,
  leaveWant: 5,
  leaveEvery: 5,
  lost: 38, // m: one that lost the player and is this far off is taken back
  near: 8, // never nearer than this
  far: 32,
  mix: [
    { shade: 1, crawler: 0, veil: 0 },
    { shade: 5, crawler: 3, veil: 1 },
    { shade: 4, crawler: 4, veil: 2 },
  ],
};

export const ANOMALY = {
  r: 0.32,
  tall: 1.9,
  damage: 40,
  push: 7, // m/s
  reach: 1.1, // begins its blow
  blowReach: 1.7, // the blow lands within this
  windSec: 0.35,
  goneSec: [12, 18], // after a blow
  // a blow during the sealing: it does not go, but reels away from the player and stays about the altar
  dazeSec: 2.8, // (BLOW_LESSON has the second lesson's)
  dazeSpeed: 1.3,
  dazeBack: 1, // m beyond the field that it may back off to
  blowRest: 8, // s from one blow to the next, at least
  blowKeeps: 0.5, // of the binding
  restSec: [22, 38], // between two visits while the taint is at its middle level
  altarRest: 5, // the same once the altar stands
  staySec: 40, // a visit
  signEvery: [14, 24],
  signSec: 3,
  signNear: [6, 16],
  appear: [9, 28], // how far to walk from where it appears
  about: 18, // m: how far from the altar it wanders during the sealing
  notice: 34, // m: it does not feel the player beyond this
  reelAt: 100, // damage in FOE.reelWithin that makes it reel
  reelSec: 1,
  reelSpeed: 0.25,
  hitSec: 0.35, // each round slows it for this long...
  hitSpeed: 0.55, // ...to this share
  wrathSpeed: 0.22, // more speed at a wrath of 1
};
// Before its first visit the anomaly gives signs only, until both are over. The altar ends it as well.
export const GRACE = { sec: 180, clues: 2 };
// how many clues settle everything, by the lesson
export const NEEDED = { 1: 4, 2: 7, 3: 10 };
// The first sight of it: from afar, and it cannot touch the player yet
export const SHOW = {
  after: 6, // s after the first clue, or the altar
  every: 0.5, // s between two looks for a place
  far: [10, 32], // m: a spot this far off...
  cone: 0.9, // ...and this near to where the player looks (rad)
  late: 20, // s after that: from then on any place will do that can be seen
  least: 7, // m: and it is gone when the player is this near
  walled: 10, // s after that: it comes from out of sight
  sec: 11,
  tries: 4, // it comes no more often for a player who will not look
  seen: 1.2, // s in the player's view that count as seen
};
export const MIKAERI = {
  openSec: 2.8, // caught by the eyes, it is open for this long
  creep: 0.3, // s it must have come nearer behind the player's back before
  openNear: 6, // m: and this near by then
  speed: 3.2,
  farSpeed: 2.4,
  far: 16,
  cone: (40 * Math.PI) / 180, // to each side of the way the player faces
  sight: 30,
  stareSec: 3.2,
  blinkSec: 0.4,
  blinkSpeed: 7,
};
export const YOBIGOE = {
  speed: 3.3,
  wander: 1.2,
  sureSec: 14, // a sound is remembered this long
  touch: 1.8, // m: it takes only who is this near to where the sound was
  arrive: 0.8,
  arrived: 0.35, // how sure it stays when it finds nothing there
  listenSec: 2.6, // it stands and listens there, open...
  alone: 1.8, // m: ...when the player is no nearer than this
  chant: 9, // m: how far the chant carries
};
export const HIKUI = {
  speed: 2.9,
  speedEaten: 0.9, // more with all it can eat
  wander: 1.3,
  sight: 24,
  flashSight: 14,
  nearDark: 1, // it feels the player this near, even in the dark
  lampPull: 0.6, // a lamp draws it as if it were this share of the distance
  memory: 8, // s it keeps going to where a light was
  eatSec: 2.8,
  eatReach: 1.6,
  bite: 0.25, // of `charge`, a lamp
};

export const SEAL = {
  altarSec: 3,
  altarReach: 2.2, // of the place
  field: 7, // m from the altar where the binding holds
  near: 20, // m: the player is at the sealing as long as the altar is this near
  // the share that a round binds while the anomaly is not open. Mikaeri stands still for whoever shoots at it, and
  // yobigoe runs at them
  shut: { mikaeri: 0.3, yobigoe: 0.39, hikui: 0.34 } satisfies Record<KindId, number>,
  perHit: 9, // of the binding, a round of the chosen kind
  hold: 12.5, // 1/s: how fast the binding runs out once it holds
  chantSec: 12,
  held: 0.75, // the same once it is bound: shooting the binding up again
  slip: 3, // 1/s: below 100 the binding slips away
  candleSec: 0.8, // to light them
  spareSec: 3, // to fill up from the altar's case, as often as the player likes
  shutSec: 30, // a wrong protocol closes the case for this long
  spare: 60, // rounds of the chosen kind, with what is in the gun, that make it full
  low: 12, // fewer than this do not bind it once
  feedSec: 2, // a shade put down gives the binding this much time back...
  feed: 6, // ...or this much of it before it holds
  feedMax: 80, // but shades alone never bring it to hold
  chantReach: 3,
  chantCone: 1, // rad: the player must face it
  chantCalls: 2, // s: how often the chant is heard
  wrath: 0.34, // a wrong protocol
};

// what the lesson changes of it: the first one gives more time (`sealTune` in logic/seal.ts tells which holds)
// What follows a blow at the altar: s it reels, and s before the next one may land. The second lesson is the first
// meeting with an anomaly that comes at the player, so it leaves more time there
export const BLOW_LESSON = {
  1: { dazeSec: ANOMALY.dazeSec, rest: ANOMALY.blowRest },
  2: { dazeSec: 4.5, rest: 14 },
  3: { dazeSec: ANOMALY.dazeSec, rest: ANOMALY.blowRest },
} satisfies Record<Lesson, { dazeSec: number; rest: number }>;
export type SealTune = Pick<typeof SEAL, 'perHit' | 'hold' | 'chantSec'>;
export const SEAL_LESSON: Record<Lesson, SealTune> = {
  1: { perHit: 12, hold: 8.3, chantSec: 8 },
  2: SEAL,
  3: SEAL,
};
export const LEAVE = { sec: 90, drain: 5 }; // after `sec` the falling school hurts, hp/s

export const USE = {
  reach: 1.7,
  exitReach: 2.6,
  trace: 1,
  paper: 1.2,
  relic: 1.5,
  supply: 0.8,
  loot: 0.8,
  switch: 0.25,
  exit: 2,
};
export const POOL = { r: 0.75, rounds: 3 }; // rounds of one kind that tell
export const COUNT = { trace: 3, pool: 3, paper: 5, supply: 10, loot: 8 };
// what the supplies are, in the order they are laid out
export const SUPPLIES = ['bandage', 'ball', 'salt', 'iron', 'paper', 'bandage', 'ball', 'bandage', 'ball'] as const;
export type SupplyId = (typeof SUPPLIES)[number];
export const SUPPLY: Record<SupplyId, number> = { bandage: 1, ball: 30, salt: 30, iron: 30, paper: 30 };
export const LOOT = ['ledger', 'photo', 'mirror', 'tape', 'mask', 'talisman', 'key', 'diary'] as const;
