// The sound settings: the popup's mute and two volumes, the numbers beside the sliders, and the two engine buses they
// set. The audition page keeps its own copy of the volume row; the saved settings are the page's.
import { musicVolume, setVolumes, sfx } from '@engine/audio/index.ts';
import { el } from '@engine/core/index.ts';
import { SFX_GAP, SOUND_DEFAULT } from '../../data/sfx.ts';
import { pageData } from '../app/state.ts';
import { writePageSave } from '../save.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// A volume reads as 0..1 with two decimals, beside and under the sliders alike.
export function soundValueText(value: number): string {
  return value.toFixed(2);
}

export function renderSoundSettings(): void {
  $<HTMLInputElement>('glSfxVolume').value = String(pageData().settings.sfx);
  $<HTMLInputElement>('glBgmVolume').value = String(pageData().settings.bgm);
  $<HTMLInputElement>('glMute').checked = pageData().settings.muted;
  renderMuteState();
  showSoundValues();
}

// The sound button crosses a slash over its mark while both volumes are muted.
export function renderMuteState(): void {
  const muted = pageData().settings.muted;
  const button = $<HTMLButtonElement>('glSoundButton');
  button.classList.toggle('muted', muted);
  button.setAttribute('aria-pressed', String(muted));
}

export function setSoundMenuOpen(open: boolean): void {
  $('glSoundMenu').hidden = !open;
  $<HTMLButtonElement>('glSoundButton').setAttribute('aria-expanded', String(open));
}

// The top band's sound button opens the small popup. The battle info popup shares the same corner, so opening one puts
// the other away; the page hands in the way to close it.
export function toggleSoundMenu(closeOther: () => void): void {
  const open = $('glSoundMenu').hidden;
  if (open) closeOther();
  setSoundMenuOpen(open);
}

// The numbers beside the two sliders, always on screen as 0..1 with two decimals.
export function showSoundValues(): void {
  $('glSfxValue').textContent = soundValueText(pageData().settings.sfx);
  $('glBgmValue').textContent = soundValueText(pageData().settings.bgm);
}

export function saveSoundSettings(): void {
  writePageSave(pageData());
  sfx('gl.button', SFX_GAP['gl.button']);
}

// The engine's two volumes; a mute keeps the saved values and sends 0 to both buses.
export function applySoundSettings(): void {
  const { sfx: effects, bgm, muted } = pageData().settings;
  setVolumes(muted ? 0 : effects, muted ? 0 : bgm);
  musicVolume(); // the music bus reads the volume the engine now holds
}

// The audition page's two volume rows, starting from the engine's defaults.
export function soundVolumes(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'sound-volumes';
  let effects = SOUND_DEFAULT.sfx;
  let music = SOUND_DEFAULT.bgm;
  const apply = () => {
    setVolumes(effects, music);
    musicVolume();
    sfxValue.textContent = soundValueText(effects);
    bgmValue.textContent = soundValueText(music);
  };
  const { row: sfxRow, value: sfxValue } = volumeRow('SFX', effects, next => {
    effects = next;
    apply();
  });
  const { row: bgmRow, value: bgmValue } = volumeRow('BGM', music, next => {
    music = next;
    apply();
  });
  box.append(sfxRow, bgmRow);
  apply();
  return box;
}

// A volume slider and the number it shows beside it.
export function volumeRow(
  label: string,
  value: number,
  onInput: (next: number) => void,
): { row: HTMLLabelElement; value: HTMLSpanElement } {
  const row = document.createElement('label');
  row.className = 'sound-volume';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.value = String(value);
  const shown = document.createElement('span');
  shown.className = 'sound-value';
  shown.textContent = soundValueText(value);
  input.addEventListener('input', () => onInput(Number(input.value)));
  row.append(name, input, shown);
  return { row, value: shown };
}
