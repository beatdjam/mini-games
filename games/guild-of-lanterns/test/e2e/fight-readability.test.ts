// The 540x1170 portrait screen: every enemy picture stays inside the stage canvas, and the log says what a hit did
// in words instead of a bare minus number after the name.
import { beforeAll, expect, test } from 'vitest';
import { el, setLang } from '@engine/core/index.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, openTrial, setSeed, stageRect } from './helpers.ts';

const W = 540;
const H = 1170;

beforeAll(async () => {
  await bootPage(noviceConqueredGuild(), {}, { width: W, height: H });
  setLang('ja');
});

function foes(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('#glStage .field-unit[data-side="enemy"]')];
}

test('every enemy picture stays inside the stage canvas on the 540x1170 portrait screen', async () => {
  for (const encounter of ENCOUNTER_IDS) {
    openTrial();
    change('#glEncounter', encounter);
    await setSeed(0);
    el<HTMLButtonElement>('[data-speed="instant"]').click();
    el<HTMLButtonElement>('#glFight').click();

    const canvas = el<HTMLCanvasElement>('#glStage .stage-canvas');
    await expect.poll(() => canvas.clientWidth, { timeout: 15000 }).toBeGreaterThan(0);
    const list = foes();
    expect(list.length, `${encounter} foes`).toBeGreaterThan(0);
    for (const foe of list) {
      const art = stageRect(foe, 'art');
      const name = `${encounter} ${foe.dataset.kind} ${foe.dataset.row}`;
      expect(art.right - art.left, `${name} width`).toBeGreaterThan(0);
      expect(art.bottom - art.top, `${name} height`).toBeGreaterThan(0);
      expect(art.left, `${name} left`).toBeGreaterThanOrEqual(0);
      expect(art.top, `${name} top`).toBeGreaterThanOrEqual(0);
      expect(art.right, `${name} right`).toBeLessThanOrEqual(canvas.clientWidth + 0.5);
      expect(art.bottom, `${name} bottom`).toBeLessThanOrEqual(canvas.clientHeight + 0.5);
    }
    el<HTMLButtonElement>('#glRebuild').click();
  }
});

test('a log line says how much damage the target took, not a bare minus number', async () => {
  openTrial();
  change('#glEncounter', 'field');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const lines = [...document.querySelectorAll<HTMLElement>('#glLog .log-line')].map(node => node.textContent ?? '');
  expect(lines.length, 'log lines').toBeGreaterThan(0);
  const hit = lines.find(line => /\d+ ダメージ/.test(line));
  expect(hit, 'a damage line').toBeTruthy();
  expect(hit).toMatch(/[^\s→]+(?: \d+)? に \d+ ダメージ/);
  expect(
    lines.every(line => !/ -\d+/.test(line)),
    'old bare minus damage stays out',
  ).toBe(true);
});
