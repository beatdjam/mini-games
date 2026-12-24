// The result frame over the stage: open, close, open again from the small button, and clear for the next battle.
import { el } from '@engine/core/index.ts';
import { musicVolume } from '@engine/audio/index.ts';
import { MUSIC_TUNE } from '../../data/music.ts';
import { duckResultMusic } from './sound.ts';
import { restoreFightActions } from './actions.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The result frame the last battle or dive left, so the small button can open it again after a close.
let lastResultBox: HTMLElement | null = null;

export function resultFrameOpen(): boolean {
  return !$('glResult').hidden || !$('glDiveResult').hidden;
}

// A jingle ended: bring the song back, still down while the result frame covers the stage.
export function restoreResultMusic(): void {
  musicVolume(resultFrameOpen() ? MUSIC_TUNE.resultDuck : 1);
}

// The result frame is up: the way-on buttons move under it and the frame sits over the stage.
export function openResultFrame(box: HTMLElement): void {
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
}

// The frame's close leaves the stage and the log visible; the small button can open the same frame again.
export function closeResultFrame(box: HTMLElement): void {
  if (box.hidden) return;
  box.hidden = true;
  lastResultBox = box;
  $('glResultReopen').hidden = false;
  duckResultMusic(false);
  updateStageFilm();
}

export function reopenResultFrame(): void {
  const box = lastResultBox;
  if (!box || box.childElementCount === 0) return;
  box.hidden = false;
  $('glResultReopen').hidden = true;
  duckResultMusic(true);
  updateStageFilm();
}

// Clear a result frame and forget it: the next battle hides the last frame and opens onto the stage.
export function hideResultFrame(box: HTMLElement): void {
  restoreFightActions();
  lastResultBox = null;
  $('glResultReopen').hidden = true;
  duckResultMusic(false);
  box.classList.remove('batch-result');
  box.hidden = true;
  box.replaceChildren();
  updateStageFilm();
}

function updateStageFilm(): void {
  $('glStageFilm').hidden = $('glResult').hidden && $('glDiveResult').hidden;
}
