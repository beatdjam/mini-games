// The playback as the screens drive it: its speed, the skip to the result, whether it is still going and the clearing
// before the next battle. boot.ts hands over run.ts's starts and ends, so the imports run one way.
import { el } from '@engine/core/index.ts';
import { arenaMatchWon } from '../../logic/arena.ts';
import type { Speed } from '../fight/session.ts';
import { hideResultFrame } from '../result/frame.ts';
import { clearWatch } from '../screens/watch.ts';
import { writePageSave } from '../save.ts';
import { devToolsEnabled } from './dev.ts';
import {
  currentDive,
  currentGuildDive,
  fightSession,
  guildPlaybackInProgress,
  guildPlaybacksList,
  setCurrentDive,
  setCurrentGuildDive,
  setGuildPlaybackSpeed,
  stageField,
} from './runtime.ts';
import { arenaMatch, guildArena, pageData, replaying, screen, setReplaying } from './state.ts';
import { isArenaMode, isDiveMode, isDungeonMode } from './mode.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The playback the build screen asks for: the fight button starts a run, the instant speed ends it, and a saved dive
// resumes at its floor. boot.ts gives these once, so this file does not import run.ts.
interface NavigationRun {
  startRun(newSeed: boolean): void;
  startGuildDiveFloor(): void;
  resumeGuildBatch(): void;
  finishDive(): void;
  finishGuildDive(): void;
  finishGuildBatch(): void;
  renderGuildDiveStatus(): void;
}

let runActions: NavigationRun | null = null;

export function initNavigation(actions: NavigationRun): void {
  runActions = actions;
}

export function runPage(): NavigationRun {
  if (!runActions) throw new Error('the page has not started');
  return runActions;
}

// The battle is still playing on the fight screen: a run is going, or a dive is between its floors, and no result
// frame has shown yet. Leaving then asks once before the page goes back to the games list.
export function battleInProgress(): boolean {
  if (screen() !== 'fight') return false;
  const parties = guildPlaybacksList();
  if (parties.length > 0) return parties.some(party => !party.dive.end) || guildPlaybackInProgress();
  const dive = currentDive();
  if (dive) return !dive.end;
  return fightSession().inProgress();
}

export function resetBattle(): void {
  fightSession().clear(true);
  setCurrentDive(null);
  setCurrentGuildDive(null);
  setReplaying(false);
  const stage = stageField();
  if (stage) stage.clear();
  else $('glStage').replaceChildren();
  $('glLog').replaceChildren();
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  hideBox($('glBuildBatchResult'));
  clearWatch();
  $('glBattle').classList.remove('watching');
  $('glWatch').hidden = true;
}

// A box the page keeps beside the result frame: the batch results have no music or buttons to put back.
export function hideBox(box: HTMLElement): void {
  box.hidden = true;
  box.replaceChildren();
}

function speedKey(value: Speed): string {
  return value === 'instant' ? 'instant' : String(value);
}

export function setSpeed(next: Speed): void {
  // A saved instant never survives outside the development entries: the speeds a player picks are the multipliers.
  const speed: Speed = next === 'instant' && !devToolsEnabled() ? 4 : next;
  fightSession().setSpeed(speed);
  setGuildPlaybackSpeed(speed);
  if (typeof speed === 'number' && pageData().speed !== speed) {
    pageData().speed = speed;
    writePageSave(pageData());
  }
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    const active = button.dataset.speed === speedKey(speed);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (speed === 'instant') endPlaybackNow();
}

// End the playback without motion: the same end the instant speed makes, while the speed itself stays what it was.
// Several groups out at once finish together.
function endPlaybackNow(): void {
  if (guildPlaybacksList().length > 1) {
    runPage().finishGuildBatch();
    return;
  }
  const guildDive = currentGuildDive();
  if (guildDive && !guildDive.end) {
    runPage().finishGuildDive();
    return;
  }
  const dive = currentDive();
  if (dive && !dive.end) runPage().finishDive();
  else if (fightSession().inProgress()) fightSession().finish();
}

// "結果へ" is for a match already won and for an "Again" replay. A first match and a dive have nothing to skip to.
function canSkipToResult(): boolean {
  if (screen() !== 'fight' || isDungeonMode() || isDiveMode()) return false;
  if (!fightSession().inProgress()) return false;
  if (replaying()) return true;
  return isArenaMode() && arenaMatchWon(guildArena().cleared, arenaMatch());
}

export function updateSkipToResult(): void {
  $('glSkipToResult').hidden = !canSkipToResult();
}

export function skipToResult(): void {
  if (!canSkipToResult()) return;
  endPlaybackNow();
  updateSkipToResult();
}
