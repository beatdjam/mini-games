// What the rules will tell the sound and do not yet: the opening of an anomaly that was lured by its rule, and the
// candles of the altar. Once logic/types.ts has them, this file goes and `GameEvent` and `Anomaly` are used alone.
import type { Anomaly, GameEvent } from '../logic/types.ts';

export type SoundEvent = GameEvent | { type: 'anomaly'; what: 'open' | 'shut' } | { type: 'candle'; on: boolean }; // one candle of the altar

// 0..1: how open it is. The field is read before its type has it
export const openOf = (a: Anomaly & { open?: number }): number => a.open ?? 0;
