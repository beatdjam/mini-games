// The dungeon departure's enemy preview after an arena match build: every way into the departure shows only the
// selected dungeon floor's enemies, and an arena match opened after a departure shows only its own match's enemies.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { ENCOUNTERS } from '../../src/data/encounters.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, openGuild, openLeagueMatch, showGuildTab } from './helpers.ts';

const GUILD = hordeConqueredGuild();
GUILD.stranded = { ...GUILD.stranded, 'cleric-1': { dungeon: 'forest', floor: 2, left: 2 } };

beforeAll(async () => {
  await bootPage(GUILD);
});

const ARENA_MATCH = 7;
const ARENA_ENEMIES = ARENA_MATCHES[ARENA_MATCH]!.enemies.map(spawn => spawn.kind);
const FLOOR_ENEMIES = DUNGEONS.forest.floors.map(floor => ENCOUNTERS[floor].enemies.map(spawn => spawn.kind));

function enemyKinds(): string[] {
  return [...el('#glBoard').querySelectorAll<HTMLElement>('.board-token.enemy')].map(
    node => node.dataset.enemyKind ?? '',
  );
}

function openArenaBuild(): void {
  openGuild();
  openLeagueMatch('crypt', ARENA_MATCH);
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(enemyKinds(), 'arena match opponents').toEqual(ARENA_ENEMIES);
}

function expectForestDeparture(name: string, floor = 0): void {
  expect(el<HTMLElement>('#glBuild').hidden, `${name} build screen`).toBe(false);
  expect(enemyKinds(), `${name} opponents`).toEqual(FLOOR_ENEMIES[floor]);
  expect(el<HTMLElement>('#glArenaEnemies').hidden, `${name} arena opponent row`).toBe(true);
  expect(el('#glArenaEnemies').childElementCount, `${name} arena opponent chips`).toBe(0);
}

function leaveDeparture(): void {
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
}

const waysIn: readonly [string, () => void][] = [
  [
    'home entry to the dungeons tab',
    () => {
      el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
      el<HTMLButtonElement>('#glHomeEntries [data-home-entry="dungeons"]').click();
      el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
    },
  ],
  [
    'sortie dungeons tab and dungeon card',
    () => {
      showGuildTab('dungeons');
      el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
    },
  ],
  [
    'home rescue card',
    () => {
      el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
      el<HTMLButtonElement>('#glHomeCards [data-home-card="rescue"] [data-home-action="self"]').click();
    },
  ],
  [
    'dungeon card rescue',
    () => {
      showGuildTab('dungeons');
      el<HTMLButtonElement>('#glDungeons [data-dungeon-rescue="forest"]').click();
    },
  ],
  [
    'reception rescue',
    () => {
      showGuildTab('reception');
      el<HTMLButtonElement>('#glReceptionRescues [data-rescue-self]').click();
    },
  ],
];

test('the departure shows its floor enemies from every way in, and an arena match after it shows its own', () => {
  for (const [name, open] of waysIn) {
    openArenaBuild();
    el<HTMLButtonElement>('#glBackToGuild').click();
    open();
    expectForestDeparture(name);
    leaveDeparture();
  }

  // A floor chip swaps the board to that floor's enemies only.
  openArenaBuild();
  el<HTMLButtonElement>('#glBackToGuild').click();
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  const floors = [...el('#glDungeonFloors').querySelectorAll<HTMLButtonElement>('[data-dive-floor]')].filter(
    chip => !chip.disabled,
  );
  const floor = floors.find(chip => Number(chip.dataset.diveFloor) > 0);
  expect(floor, 'another reachable floor').toBeTruthy();
  const floorIndex = Number(floor!.dataset.diveFloor);
  floor!.click();
  expectForestDeparture(`forest floor ${floorIndex + 1}`, floorIndex);

  // The reverse: leaving the departure selected on a deeper floor and opening an arena match shows that match alone.
  leaveDeparture();
  openArenaBuild();
  expect(enemyKinds()).not.toContain(FLOOR_ENEMIES[floorIndex]![0]);
  el<HTMLButtonElement>('#glBackToGuild').click();
});

function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function pressable(selector: string, name: string, width: number): void {
  const nodes = visible(selector);
  expect(nodes.length, `${name} count`).toBeGreaterThan(0);
  for (const node of nodes) {
    node.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = node.getBoundingClientRect();
    expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right, `${name} right`).toBeLessThanOrEqual(width + 0.5);
    expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(44);
    expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(44);
  }
}

test('the departure keeps the floor preview inside the screen at wide, phone and tester sizes', async () => {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [540, 1170],
  ] as const) {
    await page.viewport(width, height);
    await nextFrame();
    const name = `departure ${width}x${height}`;

    openArenaBuild();
    el<HTMLButtonElement>('#glBackToGuild').click();
    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
    el<HTMLButtonElement>('#glHomeCards [data-home-card="rescue"] [data-home-action="self"]').click();
    expectForestDeparture(name);

    const build = el<HTMLElement>('#glBuild');
    expect(document.documentElement.scrollWidth, `${name} document sideways`).toBeLessThanOrEqual(width);
    expect(document.body.scrollWidth, `${name} body sideways`).toBeLessThanOrEqual(width);
    expect(build.scrollWidth, `${name} build sideways`).toBeLessThanOrEqual(build.clientWidth + 1);
    expect(document.documentElement.scrollHeight, `${name} outer height`).toBeLessThanOrEqual(height + 1);

    if (width < height) {
      pressable('#glFight', `${name} main button`, width);
      pressable('#glDungeonFloors .floor-chip', `${name} floor chip`, width);
      pressable('#glDivePicks .dive-pick', `${name} party chip`, width);
      pressable('#glRetreat .retreat-word', `${name} retreat chip`, width);
      build.scrollTop = 0;
    }
    leaveDeparture();
  }
  await page.viewport(1280, 800);
});
