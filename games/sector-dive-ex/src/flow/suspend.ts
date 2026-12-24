import type { Snapshot } from '../data/types.ts';
import { el } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { toast } from '@engine/ui/index.ts';
import { requestLock } from '@engine/ui/index.ts';
import { track } from '@engine/core/index.ts';
import { BIOMES } from '../data/biomes.ts';
import { PER } from '../data/progress.ts';
import { basicW, isArcade, persist, save } from '../core/save.ts';
import {
  setContinueFrom,
  setSuspend,
  settleArcadeBossArea,
  settleBossArea,
  restoreContinue,
} from '../core/progress.ts';
import { perkIdOf } from '../core/rules.ts';
import { run, setPlayer, setRun } from '../actors/player.ts';
import { newPlayer } from '../actors/playerBuild.ts';
import { areaPlaceName, stageInfo, stageLabel } from '../core/stages.ts';
import { onDataClick } from '@engine/ui/index.ts';
import { beginDive, endRun, enterDive } from './run.ts';
import { setBuilding } from '../world/building.ts';

// ---- suspend / resume ----
let discardArm = false; // the discard button shows its confirmation
export function disarmDiscard() {
  discardArm = false;
}
// the levels in output were added to the chips' damage (+8% each) until 2026-10-23; a dive suspended before that
// has them in dmgMul, and gets them back as a multiplier of their own (lvlDmg, from save.up as newPlayer sets it)
const OLD_DMG_PER_POINT = 0.08;
function restoreSnapshot(sn: Snapshot) {
  if (sn.P.lvlDmg === undefined) sn.P.dmgMul -= OLD_DMG_PER_POINT * (save.up.dmg || 0);
  setPlayer(Object.assign(newPlayer([basicW('pistol'), null]), sn.P));
  sn.run.kind ??= 'dive'; // a checkpoint from before the run kinds is a dive (practice was never checkpointed)
  setRun(Object.assign({}, sn.run));
  run.perks = (run.perks || []).map(perkIdOf);
}
export function resumeRun() {
  const sn = save.suspend;
  if (!sn) return;
  enterDive();
  restoreSnapshot(sn);
  // a dive begun before the boss area was published has none settled: without this its D25 would be an ordinary depth
  if (isArcade()) settleArcadeBossArea();
  else settleBossArea(stageInfo(run.stage).tier);
  track('dive_resume', { level: stageInfo(run.stage).tier + 1 });
  setSuspend(null);
  persist();
  beginDive();
  requestLock();
  toast(t('susp.resumed'), 2000);
}
export function discardSuspended() {
  const sn = save.suspend;
  if (!sn) return;
  restoreSnapshot(sn);
  setSuspend(null);
  discardArm = false;
  endRun('abandon');
}
// the discard button asks once: arm, then go / cancel
function discardButtons(): string {
  if (!discardArm) return `<button class="mini-btn" data-susp="arm">${t('susp.discard')}</button>`;
  return (
    `<button class="buy" data-susp="discard">${t('susp.discardGo')}</button>` +
    `<button class="mini-btn" data-susp="cancel">${t('common.cancel')}</button>`
  );
}
export function renderSuspend() {
  const box = el('#suspendBox'),
    sn = save.suspend;
  box.hidden = !sn;
  el('#btnStart').hidden = !!sn;
  // (the new layout puts the suspended dive where the start depth is, and hides the loadout: ui/hud2.css)
  el('.base').classList.toggle('susp', !!sn);
  if (!sn) return;
  const tier = Math.floor(sn.run.stage / PER),
    b = BIOMES[sn.run.route[tier % sn.run.route.length]],
    place = stageInfo(sn.run.stage).area ? sn.run.area : undefined;
  const info = t('susp.info', {
    where: stageLabel(sn.run.stage, sn.run.bld, place),
    biome: place ? areaPlaceName(place) : b.name,
    hp: Math.ceil(sn.P.hp),
    maxHp: sn.P.maxHp,
    bits: Math.floor(sn.run.bits),
  });
  const resume = `<button class="primary" data-susp="resume">${t('susp.resume')}</button>`;
  box.innerHTML = `<p class="eyebrow">suspended</p>
    <div>${info}</div>
    <div class="row">${resume}
    ${discardButtons()}</div>`;
}
onDataClick(el('#suspendBox'), [
  'susp',
  a => {
    if (a === 'resume') resumeRun();
    else if (a === 'discard') discardSuspended();
    else {
      discardArm = a === 'arm';
      renderSuspend();
    }
  },
]);

// ARCADE: the result screen's CONTINUE goes back to the stage the dive died in: the checkpoint's head, the save as it
// was there, the dive's clock from the death, and one more CONTINUE on the count
export function continueRun() {
  const from = save.continueFrom;
  if (!from || !isArcade()) return;
  setBuilding(null); // the building left from the death must be made again from the checkpoint's seed
  restoreContinue(from);
  const sn = from.suspend;
  sn.run.time = from.time;
  sn.run.continues = from.continues + 1;
  setSuspend(sn);
  setContinueFrom(null);
  resumeRun();
}
el('#btnContinue').addEventListener('click', continueRun);
