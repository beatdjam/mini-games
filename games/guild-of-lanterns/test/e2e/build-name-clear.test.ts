// The build screen's names at the three screen sizes: the faces under the board, the board pieces, the picked
// member's column and the departure's party chips keep their boxes clear of the elements beside them. Widening the
// letters must not push a name under a neighbour either. The guild has equipment on its members, so the face row's
// marks sit below the names instead of over the pictures.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, showGuildTab, showLeagueMatches } from './helpers.ts';

const SIZES = [
  [540, 1170],
  [390, 844],
  [1280, 800],
] as const;

const NAME_SELECTORS = [
  '.build-face-name',
  '.board-name',
  '.board-enemy-name',
  '.build-member-name',
  '.build-member-heading',
  '.dive-pick-name',
];

const guild = fullRosterGuild();
guild.money = 5000;
guild.materials = 100;
for (const id of guild.roster) {
  guild.equipment[id] = { weapon: 'ironSword', armor: 'leatherArmor', accessory: 'woodenCharm' };
}

beforeAll(async () => {
  await bootPage(guild, {}, { width: 540, height: 1170 });
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(
    node => !node.closest('[hidden]') && node.getClientRects().length > 0,
  );
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function describe(node: HTMLElement): string {
  const cls = typeof node.className === 'string' ? node.className.split(/\s+/)[0] : node.tagName;
  return `${node.tagName.toLowerCase()}.${cls} "${(node.textContent ?? '').trim().slice(0, 18)}"`;
}

// Every visible box of the build screen. The canvas sits under the whole board and the hidden marks are clipped away,
// so neither is a thing a name can run into.
function screenBoxes(): { node: HTMLElement; rect: DOMRect }[] {
  const build = el<HTMLElement>('#glBuild');
  const actions = el<HTMLElement>('#glBuildActions');
  return [...build.querySelectorAll<HTMLElement>('*')]
    .filter(node => !node.closest('[hidden]') && node.getClientRects().length > 0)
    .filter(node => !actions.contains(node))
    .filter(node => !node.classList.contains('board-canvas'))
    .filter(node => !node.classList.contains('board-mark') && !node.classList.contains('reach-mark'))
    .filter(node => {
      const style = getComputedStyle(node);
      return style.display !== 'none' && style.visibility !== 'hidden';
    })
    .map(node => ({ node, rect: node.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width >= 0.5 && rect.height >= 0.5);
}

function expectNamesClear(name: string): void {
  const boxes = screenBoxes();
  const names = new Map<HTMLElement, DOMRect>();
  for (const selector of NAME_SELECTORS) {
    for (const node of visible(`#glBuild ${selector}`)) {
      const rect = node.getBoundingClientRect();
      if (rect.width >= 0.5 && rect.height >= 0.5) names.set(node, rect);
    }
  }
  expect(names.size, `${name} names found`).toBeGreaterThan(0);
  for (const [named, nameRect] of names) {
    for (const { node: other, rect: otherRect } of boxes) {
      if (other === named || other.contains(named) || named.contains(other)) continue;
      expect(
        overlaps(nameRect, otherRect),
        `${name}: ${describe(named)} ${JSON.stringify(nameRect)} overlaps ${describe(other)} ${JSON.stringify(otherRect)}`,
      ).toBe(false);
    }
  }
}

async function openArena(): Promise<void> {
  showLeagueMatches('novice');
  const list = el<HTMLElement>('#glLeagueMatches');
  const match =
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled]):not(.won)') ??
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled])');
  if (!match) throw new Error('no arena match to open');
  match.click();
  await nextFrame();
  // On an upright screen the plan sheet waits closed; opening a face shows the picked member's column too.
  const face = visible('#glBuildFaces .build-face')[0];
  if (face) {
    face.click();
    await nextFrame();
  }
}

async function openDeparture(): Promise<void> {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  await nextFrame();
  const face = visible('#glBuildFaces .build-face')[0];
  if (face) {
    face.click();
    await nextFrame();
  }
}

async function checkWithLetterSpacing(label: string): Promise<void> {
  const style = document.createElement('style');
  style.textContent = '* { letter-spacing: 0.08em !important; }';
  document.head.append(style);
  await nextFrame();
  expectNamesClear(`${label} with wider letters`);
  style.remove();
  await nextFrame();
}

test('names on the build and departure screens clear every other box at three sizes', async () => {
  for (const [width, height] of SIZES) {
    await page.viewport(width, height);
    await nextFrame();

    await openArena();
    expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
    expectNamesClear(`arena build ${width}x${height}`);
    await checkWithLetterSpacing(`arena build ${width}x${height}`);
    el<HTMLButtonElement>('#glBackToGuild').click();

    await openDeparture();
    expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
    expectNamesClear(`dungeon departure ${width}x${height}`);
    await checkWithLetterSpacing(`dungeon departure ${width}x${height}`);
    el<HTMLButtonElement>('#glBackToGuild').click();
  }
});
