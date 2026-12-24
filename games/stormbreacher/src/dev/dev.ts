// Ways into the game for checks and screenshots (the dev server only):
//   #view-auto-<mission>   a bot plays the mission (data/areas.ts has their names)
//   ?fps                                   shows the frames drawn in a second
import { showFps } from '@engine/core/index.ts';
import type { App } from '../app/boot.ts';
import { MISSIONS } from '../data/areas.ts';
import type { Mission } from '../logic/types.ts';
import { newMind } from '../../test/bots/beachBot.ts';
import { BOTS } from '../../test/bots/bots.ts';

const SKILL = 0.8;
export function autoPlay(app: App, mission: Mission): void {
  const mind = newMind();
  const bot = BOTS[mission];
  app.pilot = g => bot(g, mind, SKILL);
  app.start(mission);
}
export function initDev(app: App): void {
  Object.assign(window, { __sb: app });
  if (new URLSearchParams(location.search).has('fps')) showFps();
  const mission = MISSIONS.find(id => location.hash === `#view-auto-${id}`);
  if (mission) app.ready.then(() => autoPlay(app, mission));
}
