// Ways into the game for checks and screenshots (the dev server only):
//   #view-auto-beach / #view-auto-church   a bot plays the mission (test/bots/)
//   ?fps                                   shows the frames drawn in a second
import { showFps } from '@engine/core/index.ts';
import type { App } from '../app/boot.ts';
import type { Mission } from '../logic/types.ts';
import { beachBot, newMind } from '../../test/bots/beachBot.ts';
import { churchBot } from '../../test/bots/churchBot.ts';

const SKILL = 0.8;
export function autoPlay(app: App, mission: Mission): void {
  const mind = newMind();
  const bot = mission === 'church' ? churchBot : beachBot;
  app.pilot = g => bot(g, mind, SKILL);
  app.start(mission);
}
export function initDev(app: App): void {
  Object.assign(window, { __sb: app });
  if (new URLSearchParams(location.search).has('fps')) showFps();
  const auto = /^#view-auto-(beach|church)$/.exec(location.hash);
  if (auto) app.ready.then(() => autoPlay(app, auto[1] === 'church' ? 'church' : 'beach'));
}
