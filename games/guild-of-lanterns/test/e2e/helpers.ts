// The moves every page test shares: booting the page from a fixed save, opening a league match or the trial, and
// reading the seat drawing. A file writes its save and loads the page once, so its tests start from that state.
import { expect } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import type { GuildProgress } from '../../src/logic/arena.ts';
import { DEV_MARK } from '../../src/ui/app/dev.ts';
import { setGuildSeedForTest } from '../../src/logic/guild/memberPool.ts';
import type { PageSave } from '../../src/ui/save.ts';
import { writeGuildSave, writePageSaveFixture } from '../fixtures.ts';

// A screen's size for a page test: the wide screen unless the test passes a phone's own frame.
export interface PageSize {
  width: number;
  height: number;
}

const DESKTOP_SIZE: PageSize = { width: 1280, height: 800 };

// Write the guild's save and the page's save, then load the game, as a player's own save would open it. The imports
// read the saves when they run, so the page must be loaded after the writes. The page tests open as the development
// entries do, unless a test asks for a player's page.
export async function bootPage(
  guild: GuildProgress,
  pageSave: Partial<PageSave> = {},
  size: PageSize = DESKTOP_SIZE,
  dev = true,
): Promise<void> {
  // A reset builds a new guild from this seed, so a test that resets still names the same people.
  setGuildSeedForTest(9);
  writeGuildSave(guild);
  writePageSaveFixture(pageSave);
  (window as unknown as Record<string, boolean>)[DEV_MARK] = dev;
  await page.viewport(size.width, size.height);
  await import('../../src/main.ts');
}

// Decide the seed of the battle the next press of the fight button starts. Set it before every new battle; "Again"
// keeps the seed of the run it replays.
export async function setSeed(seed: number | null): Promise<void> {
  const { setNextSeedForTest } = await import('../../src/ui/page.ts');
  setNextSeedForTest(seed);
}

export const select = (selector: string): HTMLSelectElement => el<HTMLSelectElement>(selector);

export function change(selector: string, value: string): void {
  const element = select(selector);
  element.value = value;
  element.dispatchEvent(new Event('change'));
}

export function $guild(): HTMLElement {
  return el<HTMLElement>('#glGuild');
}

export function $build(): HTMLElement {
  return el<HTMLElement>('#glBuild');
}

export function $fight(): HTMLElement {
  return el<HTMLElement>('#glBattle');
}

export function openGuild(): void {
  if ($guild().hidden) el<HTMLButtonElement>('#glBackToGuild').click();
}

// The tab each destination belongs to, as the five tabs split them.
const GUILD_TAB_PARENT = {
  leagues: 'leagues',
  dungeons: 'dungeons',
  roster: 'roster',
  archive: 'roster',
  reception: 'guild',
  facilities: 'guild',
  shop: 'guild',
} as const;

export function showGuildTab(
  tab: 'leagues' | 'roster' | 'archive' | 'dungeons' | 'reception' | 'facilities' | 'shop',
): void {
  openGuild();
  el<HTMLButtonElement>(`#glGuildTabs [data-guild-parent="${GUILD_TAB_PARENT[tab]}"]`).click();
  if (!el<HTMLElement>(`#glGuild [data-guild-panel="${tab}"]`).hidden) return;
  const switchTab = document.querySelector<HTMLButtonElement>(`#glGuild [data-guild-switch] [data-guild-tab="${tab}"]`);
  if (switchTab) switchTab.click();
}

export function showLeagueMatches(id: string): void {
  showGuildTab('leagues');
  el<HTMLButtonElement>(`#glLeagues [data-league="${id}"]`).click();
}

export function leagueMatch(index: number): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glLeagueMatches [data-match="${index}"]`);
}

// The league card opens its match list; the first match still to win opens the build screen.
export function openLeague(id: string): void {
  showLeagueMatches(id);
  const list = el('#glLeagueMatches');
  const match =
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled]):not(.won)') ??
    list.querySelector<HTMLButtonElement>('.league-match:not([disabled])');
  if (!match) throw new Error(`no open match in ${id}`);
  match.click();
}

export function openLeagueMatch(id: string, index: number): void {
  showLeagueMatches(id);
  leagueMatch(index).click();
}

// Wipe the guild's progress from the guild screen and leave the first league's match list open.
export function resetLeague(id: string): void {
  showLeagueMatches(id);
  el<HTMLButtonElement>('#glArenaReset').click();
  el<HTMLButtonElement>('#glArenaResetYes').click();
}

export function openTrial(): void {
  openGuild();
  el<HTMLButtonElement>('#glTrialSingle').click();
}

export function selectMember(index: number): void {
  el<HTMLElement>(`#glBoard .board-token.ally[data-member-index="${index}"]`).click();
}

export function setRule(member: number, slot: number, when: string, then: string): void {
  selectMember(member);
  change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, when);
  change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, then);
}

// Make every row of the member's rules the same condition and action, so the battle keeps applying it.
export function setAllRules(member: number, when: string, then: string): void {
  selectMember(member);
  const rows = el('#glParty').querySelectorAll(`.rule[data-member="${member}"]`);
  for (let slot = 0; slot < rows.length; slot++) {
    change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="when"]`, when);
    change(`#glParty [data-member="${member}"][data-slot="${slot}"][data-role="then"]`, then);
  }
}

export function noScroll(node: HTMLElement, name: string): void {
  expect(node.scrollHeight, `${name} scrollHeight`).toBeLessThanOrEqual(node.clientHeight);
  expect(node.scrollWidth, `${name} scrollWidth`).toBeLessThanOrEqual(node.clientWidth);
}

export interface StageRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// The stage writes the rectangle of an enemy's picture and name plate in the stage's own pixels.
export function stageRect(node: HTMLElement, part: 'art' | 'plate'): StageRect {
  const left = Number(node.dataset[`${part}Left`]);
  const top = Number(node.dataset[`${part}Top`]);
  const width = Number(node.dataset[`${part}Width`]);
  const height = Number(node.dataset[`${part}Height`]);
  return { left, top, right: left + width, bottom: top + height };
}

export function rectsOverlap(a: StageRect, b: StageRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// How many different colours a row of a canvas holds. A band filled with one colour answers 1.
export function rowColorCount(canvas: HTMLCanvasElement, y: number): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  const row = ctx.getImageData(0, y, canvas.width, 1).data;
  const colors = new Set<string>();
  for (let x = 0; x < canvas.width; x++) {
    const i = x * 4;
    colors.add(`${row[i]},${row[i + 1]},${row[i + 2]}`);
  }
  return colors.size;
}

// Whether a canvas holds at least one solid pixel of the given #rrggbb colour.
export function canvasHasColor(canvas: HTMLCanvasElement, hex: string): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255) return true;
  }
  return false;
}
