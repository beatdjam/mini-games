// The dive's values. Everything here is provisional (仮). HP and MP carry from floor to floor; the party rests a
// little between floors, and a dive that returns or clears carries home a reward for the floors it cleared.

export const DIVE_TUNE = {
  restHp: 0.15, // share of max HP a living ally recovers between floors
  restMp: 0.2, // share of max MP a living ally recovers between floors
  restSpirit: 0.2, // share of max spirit a living ally recovers between floors
  expPerFloor: 10, // experience carried home for each cleared floor
  moneyPerFloor: 6, // money carried home for each cleared floor
  defaultRetreatFloor: 5, // floor (1-based) the retreat builder starts on
  defaultRetreatHpPct: 50, // %; the retreat builder starts the party HP rule at this share
  defaultRetreatMpPct: 30, // %; the retreat builder starts the mage MP rule at this share
} as const;

export type DiveTune = typeof DIVE_TUNE;
