// The page from the title to the result. A bot plays; time is stepped by hand, since CI draws a frame in seconds.
import { beforeAll, expect, test } from 'vitest';
import { el, LOOP, runSystems, t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';
import { boot, type App } from '../../src/app/boot.ts';
import { save, SAVE_KEY } from '../../src/app/storage.ts';
import { seedDice } from '../../src/logic/dice.ts';
import type { Mission } from '../../src/logic/types.ts';
import { beachBot, newMind } from '../bots/beachBot.ts';
import { churchBot } from '../bots/churchBot.ts';

const FRAME = 1 / 30;
let app: App;
beforeAll(async () => {
  LOOP.draw = false;
  app = boot();
  LOOP.maxFps = 0.001; // the tests move the time; the screen's own frames stay out of it
  LOOP.render = undefined;
  await app.ready;
}, 60000);

function play(mission: Mission, until: () => boolean, maxSec: number): void {
  const mind = newMind();
  app.pilot = g => (mission === 'church' ? churchBot : beachBot)(g, mind, 0.8);
  app.start(mission);
  for (let i = 0; i < maxSec / FRAME && !until(); i++) {
    runSystems(FRAME);
    if (app.view.ctx.g.phase === 'lost') app.retry();
  }
}
const visible = (id: string): boolean => getComputedStyle(el(id)).display !== 'none';

test('the title offers both missions once the men are loaded', () => {
  expect(el('#title').classList.contains('gone')).toBe(false);
  expect(el<HTMLButtonElement>('#goBeach').disabled).toBe(false);
  expect(el<HTMLButtonElement>('#goChurch').disabled).toBe(false);
  expect(el('#title .lead b').textContent).toBe(t('title.lead3'));
});
test('the beach is played to its result, and the survivors are kept', () => {
  seedDice(4);
  play('beach', () => visible('#end'), 320);
  expect(visible('#end')).toBe(true);
  const names = [...el('#end .names').querySelectorAll('b')].map(b => b.textContent);
  expect(names.length).toBeGreaterThan(0);
  expect(names).toEqual(save.roster.map(id => t(`name.${id}`)));
  expect(localStorage.getItem(SAVE_KEY)).toContain('"clears":1');
});
test('those men hold the church the next night', () => {
  const roster = [...save.roster];
  seedDice(5);
  app.pilot = () => ({ mx: 0, mz: 0, yaw: 0, fire: false, guard: true, dash: false, aim: null });
  el('#next').click();
  runSystems(FRAME);
  const { g } = app.view.ctx;
  expect(g.mission).toBe('church');
  expect(g.men.filter(m => m.vet).map(m => m.name)).toEqual(roster);
  expect(visible('#end')).toBe(false);
});
test('the church is held until morning', () => {
  seedDice(5);
  play('church', () => visible('#end'), 320);
  expect(visible('#end')).toBe(true);
  expect(el('#next').hidden).toBe(true);
});
test('pausing stops the fight, and going on starts it again', () => {
  app.start('church');
  app.pilot = null;
  for (let i = 0; i < 30; i++) runSystems(FRAME);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
  expect(visible('#pause')).toBe(true);
  const { t: at } = app.view.ctx.g;
  for (let i = 0; i < 30; i++) runSystems(FRAME);
  expect(app.view.ctx.g.t).toBe(at);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
  for (let i = 0; i < 5; i++) runSystems(FRAME);
  expect(visible('#pause')).toBe(false);
  expect(app.view.ctx.g.t).toBeGreaterThan(at);
});
test('the language changes on the title', () => {
  const was = el('#goBeach').textContent;
  el('#lang').click();
  expect(el('#goBeach').textContent).not.toBe(was);
  el('#lang').click();
  expect(el('#goBeach').textContent).toBe(was);
});
