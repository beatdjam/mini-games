// Saves the game can't use as they are: it has to start anyway and keep the parts that are fine.
import { expect, test, vi } from 'vitest';
import './page.ts';

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
await import('../../src/main.ts');
const { encodeStore } = await import('@engine/core/index.ts');
const { endRun, startRun } = await import('../../src/flow/run.ts');
const { goBase } = await import('../../src/flow/goBase.ts');
const { resumeRun } = await import('../../src/flow/suspend.ts');
const { update } = await import('../../src/flow/update.ts');
const data = await import('../../src/core/save.ts');

// a save code goes through the same reading as the start-up does
const load = (save: object) => data.importSave(encodeStore('SD1', { bits: 7, stageV: 2, ...save }));
startRun();
const snapshot = JSON.stringify(data.save.suspend);
endRun('abandon');
goBase();
// the checkpoint of a real run, with one part of it broken
const suspended = (part: 'run' | 'P', change: object) => {
  const sn = JSON.parse(snapshot);
  Object.assign(sn[part], change);
  return { suspend: sn };
};

test.each<[string, object]>([
  ['settings null', { settings: null }],
  ['upgrades null', { up: null }],
  ['reboot null', { pres: null }],
  ['reboot upgrades null', { pres: { count: 1, pts: 1, up: null } }],
  ['unlocked null', { unlocked: null }],
  ['bosses seen null', { bossSeen: null }],
  ['a mod without numbers', { mods: { pistol: {} } }],
  ['shortcut not a number', { shortcut: 'x' }],
  ['stash with null', { stash: [null] }],
  ['stash with an unknown weapon', { stash: [{ id: 'zzz', r: 0 }] }],
  ['stash with an unknown rarity', { stash: [{ id: 'smg', r: 9 }] }],
  ['stash with an unknown option', { stash: [{ id: 'smg', r: 1, opts: ['zzz'] }] }],
  ['loadout with an unknown weapon', { loadout: [{ id: 'zzz', r: 0 }, null] }],
  ['suspend empty', { suspend: {} }],
  ['suspend not an object', { suspend: 'x' }],
  ['suspend with an unknown sector', suspended('run', { route: [99] })],
  ['suspend without a route', suspended('run', { route: undefined })],
  ['suspend with broken chips', suspended('run', { perks: [3] })],
  ['suspend with an unknown weapon', suspended('P', { weapons: [{ id: 'zzz', r: 0 }] })],
  ['suspend without a weapon', suspended('P', { weapons: [null, null] })],
  ['suspend without a bag', suspended('P', { bag: null })],
])('the game runs on a broken save: %s', (_, broken) => {
  expect(load(broken)).toBe(true);
  expect(data.save.bits).toBe(7);
  goBase();
  if (data.save.suspend) resumeRun();
  else startRun();
  update(1 / 60);
  endRun('extract');
  goBase();
});

test('a sound save is read back unchanged', () => {
  const rail = { id: 'rail', r: 2, basic: false, plus: 12, opts: ['mag', 'crit'] };
  const save = Object.assign(data.defaultSave(), {
    bits: 1234,
    stash: [rail],
    loadout: [rail, null],
    mods: { smg: { plus: 4, r: 1 } },
    suspend: JSON.parse(snapshot),
  });
  const stored = JSON.parse(JSON.stringify(save));
  load(save);
  expect(data.save).toEqual(stored);
});

test('the assist setting of an old save (a boolean) is converted', () => {
  load({ settings: { assist: false } });
  expect(data.save.settings.assist).toBe('off');
});
