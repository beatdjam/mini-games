// The one door for random numbers. The rules draw from `battle`, the picture and the sound from `look`, so an effect
// added on screen never changes what happens in the fight. Not seeded, both are Math.random; tests seed them.
import { createStreams } from '@engine/core/index.ts';

const dice = createStreams<'battle' | 'look'>({ battle: 0, look: 0x5bd1e995 });

export const seedDice = (seed: number): void => dice.seed(seed);
export const roll = (): number => dice.stream('battle').next();
export const between = (a: number, b: number): number => a + roll() * (b - a);
export const lookRoll = (): number => dice.stream('look').next();
export const lookBetween = (a: number, b: number): number => a + lookRoll() * (b - a);
