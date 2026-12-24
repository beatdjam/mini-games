import type { ContinueFrom, RunState, Snapshot } from '../data/types.ts';
import { el } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { toast } from '@engine/ui/index.ts';
import { exitLock, releaseInputs, requestLock } from '@engine/ui/index.ts';
import { track } from '@engine/core/index.ts';
import { BIOMES } from '../data/biomes.ts';
import { PER } from '../data/progress.ts';
import { basicW, isArcade, persist, save } from '../core/save.ts';
import { setContinueFrom, setSuspend, settleArcadeBossArea, settleBossArea } from '../core/progress.ts';
import { perkIdOf } from '../core/rules.ts';
import { player, run, setPlayer, setRun } from '../actors/player.ts';
import { newPlayer } from '../actors/playerBuild.ts';
import { building, packSeen } from '../world/building.ts';
import { areaPlaceName, stageInfo, stageLabel } from '../core/stages.ts';
import { onDataClick } from '@engine/ui/index.ts';
import { beginDive, endRun, enterDive, goBase } from './run.ts';
import { RUN_KINDS } from './runKind.ts';

// ---- suspend / resume ----
// the snapshot keeps the run and the player's build; resuming regenerates the current stage from its start
const SNAP_SKIP = [
  'x',
  'z',
  'yaw',
  'pitch',
  'tile',
  'bob',
  'fy',
  'vy',
  'inv',
  'dashT',
  'sprint',
  'ddx',
  'ddz',
  'reloadT',
  'reloadMax',
  'fireCd',
  'stDelay',
];
// the optional run fields: only those can be left out of a checkpoint
type RunSnapSkipped = { [K in keyof RunState]-?: undefined extends RunState[K] ? K : never }[keyof RunState];
// run fields the checkpoint does not keep: the ones only a practice uses, and the flags a finished run sets
const RUN_SNAP_SKIP: RunSnapSkipped[] = [
  'forceBoss', // the boss a practice is for: practice is never checkpointed
  't0', // when a practice began: practice is never checkpointed
  'cleared', // set when a practice's boss goes down: practice is never checkpointed
];
let discardArm = false; // the discard button shows its confirmation
// ARCADE: the save's values that resetArcadeProgress drops, kept as they were at the last checkpoint (the stage's head)
type ArcadeHead = Omit<ContinueFrom, 'suspend' | 'time' | 'continues'>;
let arcadeHead: ArcadeHead | null = null;
const deepCopy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
// Checkpoint: the run is saved every time a stage (floor or boss room) starts, and deleted when the run ends.
// If the page is killed (e.g. a phone closing a backgrounded browser) or the player suspends by hand,
// the next launch offers RESUME from the start of that stage, with the state it had when the stage began.
function makeSnapshot() {
  // the explored map goes into the checkpoint with the building's state
  if (run.bld && building) run.bld.seen = packSeen(building);
  const p: Record<string, unknown> = {};
  Object.entries(player).forEach(([k, v]) => {
    if (!SNAP_SKIP.includes(k)) p[k] = v;
  });
  // everything in the run that is not in RUN_SNAP_SKIP, so fields added later are saved without touching this
  const r: RunState = { ...run };
  for (const k of RUN_SNAP_SKIP) delete r[k];
  // a run with no boss down yet may have no list: the checkpoint always carries one
  if (!r.bosses) r.bosses = [];
  return {
    // a deep copy, so progress after this stage's start stays out of the checkpoint
    run: JSON.parse(JSON.stringify(r)),
    P: JSON.parse(JSON.stringify(p)),
  };
}
export function checkpoint() {
  if (!run || !RUN_KINDS[run.kind].save || !player) return;
  setSuspend(makeSnapshot());
  // ARCADE: keep what the save holds now too: a death drops it, and the CONTINUE puts it back
  if (isArcade()) {
    arcadeHead = {
      bits: save.bits,
      up: deepCopy(save.up),
      loadout: deepCopy(save.loadout),
      stash: deepCopy(save.stash),
      shortcut: save.shortcut,
      startTier: save.startTier,
      peak: save.peak,
      bossArea: deepCopy(save.records.bossArea),
    };
  }
  persist();
}
// ARCADE: the dive died. Keep the stage's head (the last checkpoint) and the save as it was then for the result screen's
// CONTINUE; the run's clock and the CONTINUEs used so far go with it. Returns whether there is a head to go back to.
export function saveContinueFrom(time: number, continues: number): boolean {
  const sn = save.suspend;
  if (!arcadeHead || !sn) return false;
  setContinueFrom({ suspend: deepCopy(sn), ...arcadeHead, time, continues });
  return true;
}
export function suspendRun() {
  // the checkpoint from the start of this stage is already saved; progress since then is dropped
  releaseInputs();
  exitLock();
  discardArm = false;
  goBase();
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
