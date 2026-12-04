import { beforeAll, beforeEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, lang, t } from '@engine/core/index.ts';
import { currentGame, startSortie } from '../../src/app/play.ts';
import { state } from '../../src/app/screen.ts';
import { boot } from '../../src/app/boot.ts';
import { SAVE_KEY, initSave, save } from '../../src/app/storage.ts';
import { AMMO_COST } from '../../src/data/economy.ts';
import { untilSteps } from './steps.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

beforeEach(() => {
  localStorage.removeItem(SAVE_KEY);
  initSave();
});

function game() {
  const current = currentGame();
  if (!current) throw new Error('the sortie has not started');
  return current;
}

const AMMO = AMMO_COST.autocannon + AMMO_COST.heavyGun;
const NET = 10000 + 1000 + 1000 - AMMO;
const num = (n: number): string => n.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US');

// Starts a sortie and ends it as the script's end would: no damage, no retry, 600 s on the clock.
async function clearSortie(): Promise<void> {
  startSortie();
  const current = game();
  current.time = 600;
  current.cleared = true;
  await untilSteps(() => state === 'result');
}

test('the cleared result shows the breakdown and the funds', async () => {
  await clearSortie();
  const text = el('#sbResultPay').textContent ?? '';
  expect(el('#sbResultPay').hidden).toBe(false);
  expect(text).toContain(t('result.base', { cr: num(10000) }));
  expect(text).toContain(t('result.bonus.par', { cr: num(1000) }));
  expect(text).toContain(t('result.bonus.noRetry', { cr: num(1000) }));
  expect(text).not.toContain(t('result.bonus.depot', { cr: num(2000) }));
  expect(text).toContain(t('result.ammo', { cr: num(AMMO) }));
  expect(text).toContain(t('result.net', { cr: num(NET) }));
  expect(text).toContain(t('result.funds', { cr: num(NET) }));
  expect(text).not.toContain(t('result.noCredit'));
  expect(save.funds).toBe(NET);
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
  expect(stored.funds).toBe(NET);
  expect(stored.records.missions.m1).toEqual({ cleared: true, bestSec: 600 });
});

test('the second clear shows the breakdown and a note, and the funds do not grow', async () => {
  await clearSortie();
  await clearSortie();
  const text = el('#sbResultPay').textContent ?? '';
  expect(text).toContain(t('result.net', { cr: num(NET) }));
  expect(text).toContain(t('result.funds', { cr: num(NET) }));
  expect(text).toContain(t('result.noCredit'));
  expect(save.funds).toBe(NET);
  expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}').funds).toBe(NET);
});

test('the downed result has no breakdown and writes nothing', async () => {
  startSortie();
  const current = game();
  current.armor = 0;
  current.downed = true;
  await untilSteps(() => state === 'result');
  expect(el('#sbResultPay').hidden).toBe(true);
  expect(el('#sbResultPay').textContent).toBe('');
  expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  expect(save.funds).toBe(0);
});

test('the result names the squad that came through', async () => {
  startSortie();
  const current = game();
  current.playLog.infantry = 23;
  current.reserve = 6;
  current.time = 600;
  current.cleared = true;
  await untilSteps(() => state === 'result');
  const text = el('#sbResultRoster').textContent ?? '';
  const alive = current.battle.crowd.soldiers.filter(soldier => soldier.alive).length;
  expect(text).toContain(t('result.roster'));
  expect(text).toContain(t('result.roster.infantry', { alive, lost: 23, reserve: 6 }));
  expect(text).toContain(
    t('result.roster.allies', {
      alive: current.allies.filter(ally => !ally.down).length,
      total: current.allies.length,
    }),
  );
});
