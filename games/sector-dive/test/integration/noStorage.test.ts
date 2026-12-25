// A browser that refuses localStorage (site data blocked): the game starts and plays, it only can't remember.
import { expect, test, vi } from 'vitest';
import { element, storage } from './page.ts';

storage.broken = true;
vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
await import('../../src/main.ts');
const flow = await import('../../src/flow/state.ts');
const { endRun } = await import('../../src/flow/run.ts');
const actor = await import('../../src/actors/player.ts');
const { save } = await import('../../src/core/save.ts');

test('boots, dives and pays out without localStorage', () => {
  element('#btnStart').click();
  expect(flow.state).toBe('play');
  actor.run.bits = 10;
  endRun('extract');
  vi.runAllTimers();
  element('#btnBack').click();
  expect(save.bits).toBe(10);
  expect(flow.state).toBe('base');
});
