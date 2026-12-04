import type { BoomKind, BoomSmoke } from './boom.ts';
import { BOOM_COLOR, WARDEN_PALETTE } from './colors.ts';

// The heavy command mech's own values (SB-1850): the phases, telegraphs, the charge, the shoulder mortars, the armour
// and the falling. The kind's base values (health, height, hit radius, nav radius, walk, range, one burst shot's damage)
// live in ENEMIES.warden; the burst's damage lives there and nowhere else. Every value here is provisional and is meant
// to be settled from #view-warden.
// The warning before the mid boss comes out (SB-2318): the yard's securing starts it, the light over the land gate turns
// and the siren goes, and then the boss walks out. 仮。遊んで直す.
export const WARDEN_INTRO = {
  warnDelay: 1.5, // s from the yard's securing to the warning (s)
  warnSec: 2.5, // s the warning runs before the boss comes out (s)
  sirenEvery: 0.9, // s between the alarm's notes (s)
  beaconTurnRate: 3.2, // rad/s the light over the land gate turns
} as const;

export const WARDEN_TUNE = {
  turnRate: 1.2, // rad/s; it turns slowly, so going round it pays
  walkOutSec: 3, // s; it comes out of the gate and does not shoot for this long
  allyAggroSec: 2, // s an ally's shot keeps its attention (s; SB-2318)
  allyDamageMul: 0.05, // the share an ally's shot takes, on top of its front/flank/back plate; 12 infantry alone need ~40 s on its front (SB-2318)
  // An ally's shot takes a share of its target's full health, so a stronger warden would take stronger shots too. Against
  // the warden the share is taken of this health instead, so raising its health makes it last against the allies as well.
  allyRefHp: 400,
  stage2At: 0.6, // the share of its health at which the shoulder mortars start and the two assaults are called (provisional)
  stage3At: 0.3, // the share of its health at which the front plate comes off and it runs faster (provisional)
  stage3: {
    frontMul: 0.6, // the front plate is off: a shot from the front takes this share (provisional)
    speedMul: 1.4, // its walk is this many times faster (provisional)
    turnMul: 1.5, // it turns this many times faster (provisional)
    chargeChain: 2, // the charges it runs without a rest between them (provisional)
  },
  burst: {
    shots: 3, // the shots of one burst
    interval: 0.18, // s from one shot of the burst to the next
  },
  burstTelegraph: 0.6, // s the shoulder light shines before the first shot
  burstRest: 1.5, // s it waits after a burst before it chooses again
  charge: {
    telegraph: 0.8, // s it crouches before it runs
    distance: 25, // m the run may carry it
    speed: 16, // m/s while it runs
    damage: 25, // the armour a ram takes off a mech the ram takes it once per charge (game.ts)
    push: 3, // m a ram pushes a mech aside sideways, out of the way of the run
    stagger: 2, // s it is exposed after a wall stops the run
  },
  mortar: {
    count: 3, // the shells of one volley
    radius: 5, // m the blast of one shell covers
    warn: 2.5, // s from the warning ring to the landing
    damage: 20, // the armour a shell takes off a mech
    spread: 8, // m the shells fall around the mech
  },
  mortarEvery: 7, // s from one special (a charge, or a mortar in the second phase) to the next
  vent: {
    range: 10, // m the mech must stay behind and this near to heat the radiator plate (provisional)
    after: 1.5, // s it stays there before the vent starts (provisional)
    telegraph: 0.7, // s the back glows before the blast (provisional)
    halfAngle: 70, // deg either side of the back the blast reaches (provisional)
    damage: 30, // the armour the blast takes off the mech (provisional)
    push: 6, // m the blast throws the mech away from the warden (provisional)
    rest: 1.5, // s it waits after the blast before its three-shot burst (provisional)
  },
  frontMul: 0.25, // the armour plate: a shot from the front takes a quarter
  sideMul: 1, // the flank: a shot takes it whole
  backMul: 2, // the radiator plate on its back: a shot takes double only while the plate is open (`exposed`)
  dieSec: 3, // s it smokes before the blast
  // The look's proportions (m). The body is built from parts in view/wardenModel.ts, 6 m high at the unit its shapes are
  // written in. The charge band is the red strip the view draws ahead of it.
  look: {
    bandWidth: 6,
  },
};

// The show of a stage going up (SB-2341): the short slowdown, the middle blast at the boss, the plates thrown off in the
// third stage and the smoke from the shoulders in the second. Every value is provisional and is meant to be settled from
// #view-warden. 仮。遊んで直す.
export const WARDEN_STAGE_FX = {
  slowSec: 0.35, // s of real time the world keeps slow on the frame the stage goes up
  slowScale: 0.25, // the share of time the world keeps while it does (0-1)
  blast: 'small' as BoomKind, // the explosion at the boss; the `wardenDown` one is large, so this is the smaller kind
  // The second stage: the shoulder mortars open, so a puff comes from each shoulder (the smoke pool of a blast).
  shoulderSmoke: {
    count: 4, // the puffs one shoulder makes
    rise: 1.5, // m/s a puff climbs
    spread: 0.7, // m the widest puff starts from the vent
    size: 1, // m a puff's size when it appears
    grow: 2.2, // how many times bigger it gets by the end
    life: 2.2, // s the puff stays
    color: BOOM_COLOR.smoke,
    fade: BOOM_COLOR.smokeFade,
  } satisfies BoomSmoke,
  shoulderLift: 4.2, // m above the boss's feet its shoulder vents sit
  shoulderSide: 1.8, // m either side of its middle the vents sit
  // The third stage: the front plate comes off and its pieces fly away from the body.
  fragment: {
    count: 6, // the plates thrown off
    lift: 3.4, // m above the feet they start
    spread: 0.7, // m around the body's middle they start
    speed: 6, // m/s out from the body
    up: 3.5, // m/s upward at the start
    gravity: 18, // m/s^2
    life: 1.4, // s before a plate still in the air goes
    size: 0.55, // m across a plate
    thickness: 0.12, // m through a plate
    spin: 8, // rad/s a plate turns as it flies
    color: WARDEN_PALETTE.armor,
  },
} as const;
