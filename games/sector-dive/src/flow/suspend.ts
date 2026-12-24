import { el } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { toast } from '@engine/ui/index.ts';
import { requestLock } from '@engine/ui/index.ts';
import { track } from '@engine/core/index.ts';
import { BIOMES } from '../data/biomes.ts';
import { PER } from '../data/progress.ts';
import { persist, save } from '../core/save.ts';
import { setSuspend } from '../core/progress.ts';
import { run } from '../actors/player.ts';
import { stageInfo, stageLabel } from '../core/stages.ts';
import { onDataClick } from '@engine/ui/index.ts';
import { restoreSnapshot } from './checkpoint.ts';
import { beginDive, endRun, enterDive } from './run.ts';

// ---- a suspended run on the base screen: resume or discard (the snapshot itself is checkpoint.ts) ----
// transient state of the suspended-run box on the base screen
export const suspendUI = {
  discardArm: false, // the discard button shows its confirmation
};
export function resumeRun() {
  const sn = save.suspend;
  if (!sn) return;
  enterDive();
  restoreSnapshot(sn);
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
  suspendUI.discardArm = false;
  endRun('abandon');
}
// the discard button asks once: arm, then go / cancel
function discardButtons(): string {
  if (!suspendUI.discardArm) return `<button class="mini-btn" data-susp="arm">${t('susp.discard')}</button>`;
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
  if (!sn) return;
  const tier = Math.floor(sn.run.stage / PER),
    b = BIOMES[sn.run.route[tier % sn.run.route.length]];
  const info = t('susp.info', {
    where: stageLabel(sn.run.stage),
    biome: b.name,
    hp: Math.ceil(sn.P.hp),
    maxHp: sn.P.maxHp,
    bits: Math.floor(sn.run.bits),
  });
  const resume = `<button class="primary" data-susp="resume">${t('susp.resume')}<small>${t('susp.resumeSub')}</small></button>`;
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
      suspendUI.discardArm = a === 'arm';
      renderSuspend();
    }
  },
]);
