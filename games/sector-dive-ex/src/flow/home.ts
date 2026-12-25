import { trackLockdownEnd } from './events.ts';
import { setContinueFrom } from '../core/progress.ts';
import { setState, show } from './state.ts';
import { keepAwake, releaseInputs, exitLock } from '@engine/ui/index.ts';
import { setRun, setPlayer } from '../actors/player.ts';
import { setPlayUI } from '../ui/hud.ts';
import { dropHeldInput } from '../ui/controlState.ts';
import { renderBase } from '../screens/base.ts';
import { hud2 } from '../ui/hud2.ts';
import { LOOP, el } from '@engine/core/index.ts';
import { setMusic, musicVolume } from '@engine/audio/index.ts';
import { buildAttract } from './attract.ts';
import { disarmDiscard } from './suspend.ts';

// The way back to the base: from the result screen, or with the dive suspended

export function goBase() {
  trackLockdownEnd('suspended');
  // leaving the result screen ends the offer to continue the dive that died
  setContinueFrom(null);
  setState('base');
  keepAwake(false);
  setRun(null);
  setPlayer(null);
  setPlayUI(false);
  show('#scrBase');
  dropHeldInput();
  renderBase();
  if (hud2) LOOP.draw = false; // the new base screen covers the screen: no 3D backdrop behind it (attract.ts)
  setMusic('BASE');
  musicVolume(1);
  buildAttract();
}

export function suspendRun() {
  // the checkpoint from the start of this stage is already saved; progress since then is dropped
  releaseInputs();
  exitLock();
  disarmDiscard();
  goBase();
}
el('#btnBack').addEventListener('click', goBase);
