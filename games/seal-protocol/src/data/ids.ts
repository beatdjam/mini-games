// The names of things, shared by the data, the rules, the texts and the models.
export const KINDS = ['mikaeri', 'yobigoe', 'hikui'] as const;
export type KindId = (typeof KINDS)[number];
export const SEALS = ['salt', 'iron', 'paper'] as const;
export type SealId = (typeof SEALS)[number];
export const AMMO = ['ball', ...SEALS] as const;
export type AmmoId = (typeof AMMO)[number];
// a hair comb, a pocket watch, a woven charm, a school badge
export const CALMS = ['comb', 'watch', 'charm', 'badge'] as const;
export type CalmId = (typeof CALMS)[number];
export const PLACES = ['stage', 'music', 'science', 'shrine'] as const;
export type PlaceId = (typeof PLACES)[number];
export const FOES = ['shade', 'crawler', 'veil'] as const;
export type FoeKind = (typeof FOES)[number];
export type RoomId = string;
// How much of the protocol is left to find out: 1 the kind and the binding, 2 the relic too, 3 all four
export type Lesson = 1 | 2 | 3;
