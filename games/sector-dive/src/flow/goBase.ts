// Back to the base screen: from the result, or by suspending the run.
import { el } from '@engine/core/index.ts';
import { musicVolume, setMusic } from '@engine/audio/index.ts';
import { exitLock, keepAwake, releaseInputs } from '@engine/ui/index.ts';
import { setPlayer, setRun } from '../actors/player.ts';
import { renderBase } from '../screens/base.ts';
import { buildAttract } from './attract.ts';
import { setPlayUI, setState, show } from './state.ts';
import { suspendUI } from './suspend.ts';
import { controlState } from '../ui/controlState.ts';

el('#btnBack').addEventListener('click', goBase);
export function goBase() {
  setState('base');
  keepAwake(false);
  setRun(null);
  setPlayer(null);
  setPlayUI(false);
  // a button pressed between the run's end and its result screen was hidden before it was let go: it must not stay held
  releaseInputs();
  controlState.dashReq = false;
  show('#scrBase');
  renderBase();
  setMusic('BASE');
  musicVolume(1);
  buildAttract();
}
export function suspendRun() {
  // the checkpoint from the start of this stage is already saved; progress since then is dropped
  releaseInputs();
  exitLock();
  suspendUI.discardArm = false;
  goBase();
}
el('#btnSuspend').addEventListener('click', suspendRun);
