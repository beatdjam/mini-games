import type { RunState, ContinueFrom } from '../data/types.ts';
import { run, player } from '../actors/player.ts';
import { building, packSeen } from '../world/building.ts';
import { RUN_KINDS } from './runKind.ts';
import { setSuspend, setContinueFrom } from '../core/progress.ts';
import { isArcade, save, persist } from '../core/save.ts';

// The checkpoint: what a stage's start leaves in the save, for RESUME (flow/suspend.ts) and for ARCADE's CONTINUE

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
