// The omens a dungeon floor shows when the party cannot see its enemies yet. Everything here is provisional (仮).
import type { OmenKind } from './types.ts';

export type { OmenKind };

// The order the departure and the retreat value picker offer, and the order a floor reads when it has more than one
// trait: the lord comes first, then flight, then a tough body, and a plain crowd is the horde.
export const OMEN_KINDS: readonly OmenKind[] = ['flying', 'tough', 'horde', 'lord'];
