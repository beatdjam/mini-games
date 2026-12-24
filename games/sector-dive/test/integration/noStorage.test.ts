// A browser that refuses localStorage (site data blocked): the game starts and plays, it only can't remember.
import { expect, test, vi } from 'vitest';
import { element, storage } from './page.ts';

test('boots, dives and pays out without localStorage', async () => {
  storage.broken = true;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await import('../../src/main.ts');
  const flow = await import('../../src/flow/state.ts');
  const { endRun } = await import('../../src/flow/run.ts');
  const { run } = await import('../../src/actors/player.ts').then(m => (element('#btnStart').click(), m));
  expect(flow.state).toBe('play');
  run.bits = 10;
  endRun('extract');
  vi.runAllTimers();
  element('#btnBack').click();
  const { save } = await import('../../src/core/save.ts');
  expect(save.bits).toBe(10);
  expect(flow.state).toBe('base');
});
