// The sound button sits in the top band on every screen: the guild, the build screen and the fight. Its popup holds
// the mute and the two volumes, and the mute it sets stays in the page's save.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { SAVE_KEY } from '../../src/ui/save.ts';
import { bootPage, openTrial } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild(), { settings: { sfx: 0.5, bgm: 0.3, muted: false } });
});

const soundButton = (): HTMLButtonElement => el<HTMLButtonElement>('#glSoundButton');
const soundMenu = (): HTMLElement => el<HTMLElement>('#glSoundMenu');
const mute = (): HTMLInputElement => el<HTMLInputElement>('#glMute');

function savedSettings(): { sfx: number; bgm: number; muted: boolean } {
  return JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}').settings;
}

function setMute(muted: boolean): void {
  const box = mute();
  box.checked = muted;
  box.dispatchEvent(new Event('change'));
}

function openSound(): void {
  if (soundMenu().hidden) soundButton().click();
}

function closeSound(): void {
  if (!soundMenu().hidden) soundButton().click();
}

// The button fits inside the band's visible width on every screen.
function expectButtonInBand(): void {
  const band = el<HTMLElement>('.topbar').getBoundingClientRect();
  const button = soundButton().getBoundingClientRect();
  expect(button.width).toBeGreaterThan(0);
  expect(button.left).toBeGreaterThanOrEqual(band.left);
  expect(button.right).toBeLessThanOrEqual(band.right);
}

test('the sound button toggles the mute from the guild, the build screen and the fight, and saves it', () => {
  // The guild: the button belongs to the top band, and the popup starts closed.
  expect(soundButton().closest('.topbar')).not.toBeNull();
  expectButtonInBand();
  expect(soundMenu().hidden).toBe(true);
  openSound();
  expect(soundButton().getAttribute('aria-expanded')).toBe('true');
  expect(el<HTMLInputElement>('#glSfxVolume').value).toBe('0.5');
  expect(el<HTMLInputElement>('#glBgmVolume').value).toBe('0.3');
  expect(el('#glSfxValue').textContent).toBe('0.50');
  expect(el('#glBgmValue').textContent).toBe('0.30');

  // The volumes and the mute left the battle info popup.
  expect(el('#glFightInfo').querySelector('#glSfxVolume')).toBeNull();
  expect(el('#glFightInfo').querySelector('#glMute')).toBeNull();

  // Muting shows on the button and stays in the page's save.
  expect(mute().checked).toBe(false);
  expect(soundButton().classList.contains('muted')).toBe(false);
  setMute(true);
  expect(soundButton().classList.contains('muted')).toBe(true);
  expect(soundButton().getAttribute('aria-pressed')).toBe('true');
  expect(savedSettings().muted).toBe(true);

  // The build screen keeps the same button, and its popup reads the saved mute.
  closeSound();
  openTrial();
  expect(soundButton().closest('.topbar')).not.toBeNull();
  expectButtonInBand();
  openSound();
  expect(mute().checked).toBe(true);
  expect(soundButton().classList.contains('muted')).toBe(true);
  setMute(false);
  expect(savedSettings().muted).toBe(false);
  expect(soundButton().classList.contains('muted')).toBe(false);

  // The fight keeps the button too, and the mute it sets goes to the save.
  closeSound();
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glBattle').hidden).toBe(false);
  expect(soundButton().closest('.topbar')).not.toBeNull();
  expectButtonInBand();
  openSound();
  expect(mute().checked).toBe(false);
  setMute(true);
  expect(savedSettings().muted).toBe(true);
  expect(soundButton().getAttribute('aria-pressed')).toBe('true');
});
