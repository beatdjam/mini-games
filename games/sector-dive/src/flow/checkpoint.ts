// The run's snapshot in the save: taken at the start of every stage, put back on resume.
import type { RunState, Snapshot } from '../data/types.ts';
import { basicW, persist } from '../core/save.ts';
import { setSuspend } from '../core/progress.ts';
import { perkIdOf } from '../core/rules.ts';
import { player, run, setPlayer, setRun } from '../actors/player.ts';
import { newPlayer } from '../actors/newPlayer.ts';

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
  'ddx',
  'ddz',
  'reloadT',
  'reloadMax',
  'fireCd',
  'stDelay',
];
// Checkpoint: the run is saved every time a stage (floor or boss room) starts, and deleted when the run ends.
// If the page is killed (e.g. a phone closing a backgrounded browser) or the player suspends by hand,
// the next launch offers RESUME from the start of that stage, with the state it had when the stage began.
function makeSnapshot() {
  const p: Record<string, unknown> = {};
  Object.entries(player).forEach(([k, v]) => {
    if (!SNAP_SKIP.includes(k)) p[k] = v;
  });
  const r: RunState = {
    stage: run.stage,
    kills: run.kills,
    bits: run.bits,
    perks: run.perks,
    bosses: run.bosses || [],
    startTier: run.startTier,
    route: run.route,
  };
  // a deep copy: the arrays (perks, bosses, route) would otherwise be the live run's, and chips and bosses
  // taken mid-stage got into the checkpoint
  return { run: JSON.parse(JSON.stringify(r)), P: JSON.parse(JSON.stringify(p)) };
}
export function checkpoint() {
  if (!run || run.practice || !player) return;
  setSuspend(makeSnapshot());
  persist();
}
export function restoreSnapshot(sn: Snapshot) {
  setPlayer(Object.assign(newPlayer([basicW('pistol'), null]), sn.P));
  setRun(Object.assign({}, sn.run));
  run.perks = (run.perks || []).map(perkIdOf);
}
