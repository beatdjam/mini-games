// Whom a new man is. A name belongs to one man for the whole campaign: nobody has it who is there or who has fallen.
import { RECRUIT_NAMES, SQUAD_NAMES } from '../data/names.ts';
import type { Game } from './types.ts';

// `n` names out of `pool` that are not among `there`. With all of them used up, those of the fallen come round again.
export function freeNames(g: Game, pool: readonly string[], n: number, there: readonly string[]): string[] {
  const others = pool.filter(name => !there.includes(name));
  const fell = (name: string): boolean => g.fallen.includes(name) || g.gone.includes(name);
  return [...others.filter(name => !fell(name)), ...others.filter(fell)].slice(0, Math.max(0, n));
}
export const recruits = (g: Game, n: number, there: readonly string[]): string[] =>
  freeNames(g, [...RECRUIT_NAMES, ...SQUAD_NAMES], n, there);
export function nextOfSquad(g: Game): string {
  const there = g.men.filter(m => !m.dead).map(m => m.name);
  return freeNames(g, [...SQUAD_NAMES, ...RECRUIT_NAMES], 1, there)[0];
}
