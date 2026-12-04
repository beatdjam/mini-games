// The swarm spike (exp/sb-swarm-no-ammo, 2026-12-04): no ammo count on the main gun, so the enemies can come in crowds.
// Only on this branch; the values are a first guess to play, not a balance.
export const SWARM_SPIKE = {
  infiniteMain: true, // the main gun never runs dry
  budgetMul: 3, // each sector's trickle budget
  counterMul: 3, // each sector's counterattack
  aheadMin: 10, // an enemy of the trickle or the counterattack comes out at least this far inland of the mech (m), never behind it
  allyHpMul: 3, // the allied mechs' health, so they last in the crowd
  secureArmor: 30, // the armour a securing gives back (of 200)
} as const;
