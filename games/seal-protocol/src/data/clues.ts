// What can be found in the school, by name: `Prop.what` and `Clue.what` are the names here, and the words for them are
// in src/i18n/ (data.clue, data.relic, data.loot, data.supply). A clue crosses off one candidate, so it may only be put
// in a dive whose truth is another one.
import { type AmmoId, CALMS, type CalmId, type KindId, type PlaceId, type SealId } from './ids.ts';

export type ClueDef =
  | { what: string; slot: 'kind'; ruledOut: KindId }
  | { what: string; slot: 'bind'; ruledOut: SealId }
  | { what: string; slot: 'calm'; ruledOut: CalmId }
  | { what: string; slot: 'place'; ruledOut: PlaceId };

// Each anomaly leaves its own trace and one of another's, never the one that speaks against it:
// mikaeri: steps and barricade; yobigoe: barricade and bulb; hikui: bulb and steps.
export const TRACES = [
  { what: 'steps', slot: 'kind', ruledOut: 'yobigoe' }, // footprints that turn round, past a bell that was ringing
  { what: 'barricade', slot: 'kind', ruledOut: 'hikui' }, // a door shut from inside, ears drawn on it, a lamp still on
  { what: 'bulb', slot: 'kind', ruledOut: 'mikaeri' }, // burnt black, above a chair that faces the door
] as const satisfies readonly ClueDef[];

// a pool that a wrong round went through; the round is the one crossed off
export const POOLS = [
  { what: 'pool-salt', slot: 'bind', ruledOut: 'salt' },
  { what: 'pool-iron', slot: 'bind', ruledOut: 'iron' },
  { what: 'pool-paper', slot: 'bind', ruledOut: 'paper' },
] as const satisfies readonly ClueDef[];

export const PAPERS = [
  { what: 'mother-letter', slot: 'calm', ruledOut: 'comb' },
  { what: 'drama-notes', slot: 'calm', ruledOut: 'comb' },
  { what: 'library-card', slot: 'calm', ruledOut: 'comb' },
  { what: 'duty-log', slot: 'calm', ruledOut: 'watch' },
  { what: 'repair-slip', slot: 'calm', ruledOut: 'watch' },
  { what: 'class-essay', slot: 'calm', ruledOut: 'watch' },
  { what: 'craft-diary', slot: 'calm', ruledOut: 'charm' },
  { what: 'brother-memo', slot: 'calm', ruledOut: 'charm' },
  { what: 'nurse-log', slot: 'calm', ruledOut: 'charm' },
  { what: 'radio-log', slot: 'calm', ruledOut: 'badge' },
  { what: 'lost-list', slot: 'calm', ruledOut: 'badge' },
  { what: 'song-request', slot: 'calm', ruledOut: 'badge' },
] as const satisfies readonly ClueDef[];

export const CLUES: readonly ClueDef[] = [...TRACES, ...POOLS, ...PAPERS];
export const RELICS = CALMS; // a relic's `what` is its CalmId

// what is carried home; each says a little of the night of the festival
export const LOOT = ['tape', 'poster', 'timetable', 'photo', 'rollbook', 'lantern'] as const;
export type LootId = (typeof LOOT)[number];
export const SUPPLIES: readonly (AmmoId | 'bandage')[] = ['ball', 'salt', 'iron', 'paper', 'bandage'];
