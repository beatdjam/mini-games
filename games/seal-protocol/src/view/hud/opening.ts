// The opening: an anomaly that was lured by its own rule stands open for a moment, and rounds bind it in full
import type { Game } from '../../logic/types.ts';

const OPEN_AT = 0.5; // from here on the screen calls it open

// null while the rules do not tell of it (`anomaly.open`, 0..1)
export function opening(g: Game): number | null {
  const a: Game['anomaly'] & { open?: number } = g.anomaly;
  return a.open ?? null;
}
export const isOpen = (g: Game): boolean => (opening(g) ?? 0) >= OPEN_AT;
