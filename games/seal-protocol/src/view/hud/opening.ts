// The opening: an anomaly that was lured by its own rule stands open for a moment, and rounds bind it in full
import * as dive from '../../logic/dive.ts';
import type { Game } from '../../logic/types.ts';

const OPEN_AT = 0.5; // from here on the screen calls it open

// null while the rules do not tell of it (`anomaly.open`, 0..1)
export function opening(g: Game): number | null {
  const a: Game['anomaly'] & { open?: number } = g.anomaly;
  return a.open ?? null;
}
export const isOpen = (g: Game): boolean => (opening(g) ?? 0) >= OPEN_AT;

// what `use` does at the standing altar, once the rules have it: its candles, or the case with spare rounds
const rules: typeof dive & { altarUse?: (g: Game) => 'spare' | 'candles' | null } = dive;
export const altarWork = (g: Game): 'spare' | 'candles' | null => rules.altarUse?.(g) ?? null;
