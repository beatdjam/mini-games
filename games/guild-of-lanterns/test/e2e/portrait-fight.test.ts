// A phone held upright: the fight keeps the stage on top, the member cards and the log share the foot behind a switch,
// the name plates keep their numbers inside them, and the result frame takes the width with its buttons at the foot.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch, setSeed, stageRect } from './helpers.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  await bootPage(noviceConqueredGuild(), {}, { width: W, height: H });
});

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

// The page, its body, the app and the fight screen keep their width: the log scrolls inside its pane, never sideways.
function noSideScroll(name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(W);
  const battle = el<HTMLElement>('#glBattle');
  expect(battle.scrollWidth, `${name} battle`).toBeLessThanOrEqual(battle.clientWidth + 1);
}

// A press stands inside the screen and takes a finger.
function pressableRect(rect: DOMRect, name: string): void {
  expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.right, `${name} right`).toBeLessThanOrEqual(W + 0.5);
  expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(44);
  expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(44);
}

test('the stage stands on top and the foot switches between the member cards and the log', async () => {
  openLeagueMatch('novice', 1);
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="2"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  noSideScroll('fight');

  // The switch takes a row of its own at the top of the foot, and both presses take a finger.
  const tabs = visible('#glFightSubtabs [data-fight-tab]');
  expect(tabs).toHaveLength(2);
  for (const tab of tabs) pressableRect(tab.getBoundingClientRect(), 'fight tab');
  const stage = el<HTMLElement>('#glBattle .fight-stage').getBoundingClientRect();
  const switchRow = el<HTMLElement>('#glFightSubtabs').getBoundingClientRect();
  expect(switchRow.top, 'switch under the stage').toBeGreaterThanOrEqual(stage.bottom - 0.5);

  // The sound button stays in the top band, and the ellipsis opens the screen's other actions in a panel below it.
  pressableRect(el<HTMLElement>('#glSoundButton').getBoundingClientRect(), '#glSoundButton');
  const menuButton = el<HTMLButtonElement>('#glTopMenuButton');
  pressableRect(menuButton.getBoundingClientRect(), '#glTopMenuButton');
  expect(el<HTMLElement>('#glTopMenu').getClientRects()).toHaveLength(0);
  menuButton.click();
  expect(menuButton.getAttribute('aria-expanded')).toBe('true');
  const menu = el<HTMLElement>('#glTopMenu');
  expect(menu.getClientRects().length).toBeGreaterThan(0);
  const panel = menu.getBoundingClientRect();
  expect(panel.left).toBeGreaterThanOrEqual(-0.5);
  expect(panel.right).toBeLessThanOrEqual(W + 0.5);
  for (const selector of ['#glFightInfoButton', '#glRebuild', '#glBackToGuild']) {
    const rect = el<HTMLElement>(selector).getBoundingClientRect();
    pressableRect(rect, selector);
    expect(rect.top, `${selector} in the action panel`).toBeGreaterThanOrEqual(panel.top - 0.5);
    expect(rect.bottom, `${selector} in the action panel`).toBeLessThanOrEqual(panel.bottom + 0.5);
  }
  // The three speeds stand in the band without opening the panel.
  expect(el<HTMLElement>('#glTopMenu').querySelector('[data-speed]')).toBeNull();
  for (const speed of ['1', '2', '4', 'instant']) {
    const rect = el<HTMLElement>(`[data-speed="${speed}"]`).getBoundingClientRect();
    pressableRect(rect, `[data-speed="${speed}"]`);
  }
  menuButton.click();
  expect(el<HTMLElement>('#glTopMenu').getClientRects()).toHaveLength(0);

  // The member cards come first; the log waits behind its own press.
  expect(el<HTMLElement>('#glFightSeats').getClientRects().length).toBeGreaterThan(0);
  expect(el<HTMLElement>('#glLog').getClientRects()).toHaveLength(0);
  tabs[1]!.click();
  expect(el<HTMLElement>('#glFightSeats').getClientRects()).toHaveLength(0);
  expect(el<HTMLElement>('#glLog').getClientRects().length).toBeGreaterThan(0);
  await expect.poll(() => el<HTMLElement>('#glLog').textContent?.length ?? 0, { timeout: 15000 }).toBeGreaterThan(0);
  tabs[0]!.click();
  expect(el<HTMLElement>('#glFightSeats').getClientRects().length).toBeGreaterThan(0);
  expect(el<HTMLElement>('#glLog').getClientRects()).toHaveLength(0);
});

test('a name plate keeps its HP numbers inside the plate on the portrait stage', async () => {
  const foes = (): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>('#glStage .field-unit[data-side="enemy"]'),
  ];
  await expect.poll(() => foes().length, { timeout: 15000 }).toBeGreaterThan(0);
  const canvas = el<HTMLCanvasElement>('#glStage .stage-canvas');
  await expect.poll(() => canvas.width, { timeout: 15000 }).toBeGreaterThan(0);
  const ctx = canvas.getContext('2d');
  expect(ctx).not.toBeNull();
  const ratio = canvas.width / canvas.clientWidth;
  expect(ratio).toBeGreaterThan(0);

  for (const foe of foes()) {
    const plate = stageRect(foe, 'plate');
    const height = plate.bottom - plate.top;
    // The HP row sits at 37px from the plate's top, so a shorter plate cuts the numbers.
    expect(height, 'plate height').toBeGreaterThanOrEqual(43.5);
    expect(plate.top + 40, 'HP row inside the plate').toBeLessThanOrEqual(plate.bottom + 0.5);

    // The row of the HP numbers holds bright text over the plate's dark face.
    const left = Math.max(0, Math.floor(plate.left * ratio));
    const top = Math.max(0, Math.floor((plate.top + 28) * ratio));
    const width = Math.min(canvas.width - left, Math.ceil((plate.right - plate.left) * ratio));
    const rows = Math.min(canvas.height - top, Math.ceil(12 * ratio));
    expect(width, 'plate pixels').toBeGreaterThan(0);
    expect(rows, 'plate pixels').toBeGreaterThan(0);
    const data = ctx!.getImageData(left, top, width, rows).data;
    let bright = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (data[at]! > 180 && data[at + 1]! > 180 && data[at + 2]! > 180) bright++;
    }
    expect(bright, 'HP numbers drawn inside the plate').toBeGreaterThan(0);
  }
});

test('the enemy pictures stay inside the stage canvas on the portrait screen', async () => {
  const canvas = el<HTMLCanvasElement>('#glStage .stage-canvas');
  await expect.poll(() => canvas.clientWidth, { timeout: 15000 }).toBeGreaterThan(0);
  const list = [...document.querySelectorAll<HTMLElement>('#glStage .field-unit[data-side="enemy"]')];
  expect(list.length).toBeGreaterThan(0);
  for (const foe of list) {
    const art = stageRect(foe, 'art');
    expect(art.right - art.left, `${foe.dataset.kind} width`).toBeGreaterThan(0);
    expect(art.bottom - art.top, `${foe.dataset.kind} height`).toBeGreaterThan(0);
    expect(art.left, `${foe.dataset.kind} left`).toBeGreaterThanOrEqual(0);
    expect(art.top, `${foe.dataset.kind} top`).toBeGreaterThanOrEqual(0);
    expect(art.right, `${foe.dataset.kind} right`).toBeLessThanOrEqual(canvas.clientWidth + 0.5);
    expect(art.bottom, `${foe.dataset.kind} bottom`).toBeLessThanOrEqual(canvas.clientHeight + 0.5);
  }
});

test('the result frame takes the width and keeps its buttons at the foot', async () => {
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  const frame = el<HTMLElement>('#glResult');
  await expect.poll(() => !frame.hidden, { timeout: 15000 }).toBe(true);
  noSideScroll('result');

  const frameRect = frame.getBoundingClientRect();
  expect(frameRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(frameRect.right).toBeLessThanOrEqual(W + 0.5);
  expect(frameRect.width, 'frame width').toBeGreaterThanOrEqual(W - 1);
  // The frame may scroll down inside itself, never sideways.
  expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth + 1);

  const actions = frame.querySelector<HTMLElement>('.result-actions');
  expect(actions, 'result actions').not.toBeNull();
  frame.scrollTop = frame.scrollHeight;
  const actionsRect = actions!.getBoundingClientRect();
  const foot = frame.getBoundingClientRect();
  expect(foot.bottom - actionsRect.bottom, 'actions at the foot').toBeGreaterThanOrEqual(-0.5);
  expect(foot.bottom - actionsRect.bottom, 'actions at the foot').toBeLessThanOrEqual(16);
  const buttons = visible('#glResult .result-actions button');
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    pressableRect(button.getBoundingClientRect(), 'result button');
    expect(button.scrollWidth, 'result button words').toBeLessThanOrEqual(button.clientWidth + 1);
  }
  expect(el<HTMLButtonElement>('#glResult .result-close').getClientRects().length).toBeGreaterThan(0);
});
