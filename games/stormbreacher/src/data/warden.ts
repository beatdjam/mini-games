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
  frontMul: 0.25, // the armour plate: a shot from the front takes a quarter
  sideMul: 1, // the flank: a shot takes it whole
  backMul: 2, // the radiator plate on its back: a shot takes double (and while it is exposed)
  dieSec: 3, // s it smokes before the blast
  // The look's proportions (m). The body is built from parts in view/wardenModel.ts, 6 m high at the unit its shapes are
  // written in. The charge band is the red strip the view draws ahead of it.
  look: {
    bandWidth: 6,
  },
};
