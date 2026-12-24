// Which bot plays which mission.
import type { Controls, Game, Mission } from '../../src/logic/types.ts';
import { beachBot, type BotMind } from './beachBot.ts';
import { churchBot } from './churchBot.ts';
import { drillBot } from './drillBot.ts';
import { marchBot } from './marchBot.ts';

export type Bot = (g: Game, mind: BotMind, skill: number) => Controls;
export const BOTS: Record<Mission, Bot> = {
  drill: drillBot,
  beach: beachBot,
  church: churchBot,
  bridge: marchBot,
  town: marchBot,
  station: marchBot,
  capital: marchBot,
};
