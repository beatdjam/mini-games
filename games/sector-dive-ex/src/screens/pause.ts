import { el } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { musicVolume } from '@engine/audio/index.ts';
import { exitLock, releaseInputs, requestLock } from '@engine/ui/index.ts';
import { isArcade } from '../core/save.ts';
import { run } from '../actors/player.ts';
import { bigmap } from '../ui/hud.ts';
import { renderSettings } from '@engine/ui/index.ts';
import { setState, show, state } from '../flow/state.ts';
import { endRun } from '../flow/run.ts';
import { suspendRun } from '../flow/suspend.ts';
import { RUN_KINDS } from '../flow/runKind.ts';
import { statsHTML } from '../ui/runText.ts';
export function pause() {
  if (state !== 'play') return;
  setState('pause');
  releaseInputs();
  exitLock();
  bigmap.hidden = true;
  musicVolume(0.4);
  renderSettings();
  el('#btnSuspend').hidden = !RUN_KINDS[run.kind].save;
  armAbandon(false);
  el('#pauseChips').innerHTML = statsHTML();
  show('#scrPause');
}
el('#btnResume').addEventListener('click', () => {
  show(null);
  setState('play');
  musicVolume(1);
  requestLock();
});
// the abandon button asks once: the first click arms it (its label then says what abandoning means), the second ends
// the run. The label goes through data-i18n, so a language switch on the pause screen keeps it
let abandonArmed = false;
function armAbandon(on: boolean) {
  abandonArmed = on;
  const b = el('#btnAbandon'),
    key = on ? 'pause.abandonGo' : 'pause.abandon';
  b.dataset.i18n = key;
  b.textContent = t(key);
  const note = el('#abandonNote');
  note.hidden = !on;
  if (on) {
    const noteKey = isArcade() ? 'pause.abandonNoteArcade' : 'pause.abandonNote';
    note.dataset.i18n = noteKey;
    note.textContent = t(noteKey);
  }
}
el('#btnAbandon').addEventListener('click', () => {
  if (abandonArmed) endRun('abandon');
  else armAbandon(true);
});
el('#btnSuspend').addEventListener('click', suspendRun);
