// Plays a whole sortie with a bot, for the tests and for looking at the balance.
import { seedDice } from '../../src/logic/dice.ts';
import { newSortie, retrySortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Controls, Game, GameEvents, Mission } from '../../src/logic/types.ts';
import { beachBot, newMind } from './beachBot.ts';
import { churchBot } from './churchBot.ts';
import { drillBot } from './drillBot.ts';

export interface RunOptions {
  mission: Mission;
  seed: number;
  skill?: number;
  care?: boolean;
  shield?: 'always' | 'never'; // overrides what the bot does with the shield (default: it takes the volleys and lets go)
  maxSec?: number;
  each?: (g: Game, frame: number) => void;
}
export interface RunResult {
  g: Game;
  frames: number;
  won: boolean;
  events: Partial<Record<keyof GameEvents, number>>;
}
export const FPS = 60;

// moments no one can pass without the shield
const mustGuard = (g: Game): boolean =>
  g.gun.st === 'aim' || g.gun.st === 'catch' || g.gun.st === 'hold' || g.mech.shell || g.night.walker?.st === 'aim';
function shieldRule(g: Game, c: Controls, rule: RunOptions['shield']): void {
  if (!rule || mustGuard(g)) return;
  if (rule === 'always') c.guard = true;
  else if (!(c.fire && c.guard)) c.guard = false;
}
export function runSortie(o: RunOptions): RunResult {
  seedDice(o.seed);
  const events: RunResult['events'] = {};
  const g = newSortie(o.mission, type => {
    events[type] = (events[type] ?? 0) + 1;
  });
  const mind = newMind(o.care ?? true, o.seed % 2 === 1);
  const bot = { drill: drillBot, beach: beachBot, church: churchBot }[o.mission];
  let frames = 0;
  for (; frames < FPS * (o.maxSec ?? 300) && g.gun.st !== 'done'; frames++) {
    const c = bot(g, mind, o.skill ?? 0.8);
    shieldRule(g, c, o.shield);
    stepSortie(g, c, 1 / FPS);
    if (g.phase === 'lost') retrySortie(g);
    o.each?.(g, frames);
  }
  return { g, frames, won: g.gun.st === 'done', events };
}
