// The buttons under a result. The fight's own four way-on buttons live in the top band: a result moves the ones it offers
// under itself, and they go back when it is cleared. Beside them stand the ways to the next place.
import { reasonNode } from '../reasons.ts';
import { el } from '@engine/core/index.ts';
import { FIGHT_ACTION_IDS, type FightActionsModel, type ResultNextModel } from './nextModel.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// Before a result, the fight offers its ways on: a match and the trial keep "Again" and "Rebuild", and the guild's dive
// offers neither. The result then swaps in its own buttons.
export function prepareFightActions(replayable = true): void {
  $('glNext').hidden = true;
  $('glGuildReturn').hidden = true;
  $('glAgain').hidden = !replayable;
  $('glRebuild').hidden = !replayable;
  $('glResultReopen').hidden = true;
  for (const id of FIGHT_ACTION_IDS) {
    $<HTMLButtonElement>(id).classList.remove('primary');
  }
}

// The fight's way-on buttons stay in the top band until a result moves them under the result frame.
export function restoreFightActions(): void {
  const controls = document.querySelector<HTMLElement>('#glTopFightControls');
  if (!controls) return;
  const batch = $('glBatch');
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (button.parentElement !== controls) controls.insertBefore(button, batch);
  }
}

export function applyFightActions(model: FightActionsModel): void {
  for (const id of FIGHT_ACTION_IDS) $(id).hidden = !model.visible.includes(id);
  if (model.primary) $<HTMLButtonElement>(model.primary).classList.add('primary');
}

export function resultActions(next: ResultNextModel, trial: string | null = null): HTMLElement {
  const row = document.createElement('div');
  row.className = 'result-actions';
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (!button.hidden) row.append(button);
  }
  for (const action of next.actions ?? [next]) row.append(resultNextButton(action));
  if (trial) row.append(resultTrialButton(trial));
  return row;
}

function resultTrialButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gl-btn result-next';
  button.dataset.resultTrial = '';
  button.textContent = label;
  return button;
}

// The secondary way on: the same way in a home card carries, so the click goes through the home's own walk. A disabled
// way carries its reason under the button.
function resultNextButton(next: ResultNextModel): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'result-next-action';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gl-btn result-next';
  button.dataset.resultNext = next.kind;
  button.dataset.homeGo = next.target.kind;
  if (next.target.kind === 'dungeon') {
    button.dataset.homeDungeon = next.target.dungeon;
    if (next.target.rescueFloor !== undefined) button.dataset.homeRescue = String(next.target.rescueFloor);
  }
  if (next.target.kind === 'match') {
    button.dataset.homeLeague = next.target.league;
    button.dataset.homeMatch = String(next.target.match);
  }
  button.disabled = next.disabled ?? false;
  button.textContent = next.label;
  wrap.append(button);
  const reason = reasonNode(next.reason);
  if (reason) wrap.append(reason);
  return wrap;
}

export function batchGoButton(next: string, target: string, label: string, primary: boolean): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = primary ? 'gl-btn gl-btn-main result-next' : 'gl-btn result-next';
  button.dataset.resultNext = next;
  button.dataset.homeGo = target;
  button.textContent = label;
  return button;
}
