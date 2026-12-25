import { makePortal, makeTerminal } from '../world/portals.ts';
import { COLOR } from '../data/colors.ts';
import { t } from '@engine/core/index.ts';
import { isArcade } from '../core/save.ts';
import { isMilestone } from '../data/progress.ts';

// The gates and the terminal that stand in the arena once its boss is down

// the gates round (cx, cz), the middle of the arena, once the boss of depth `tier` is down: forward and back to base,
// and at a milestone a terminal between them, where the dive's bits buy levels (screens/levelup.ts). Also when the
// player comes back to the boss room's floor after the fight (flow/events.ts resetFloorEvents)
export function putBossGates(cx: number, cz: number, tier: number) {
  makePortal(cx + 6, cz - 2, COLOR.amber, 'next', t('boss.forward'));
  // ARCADE: a dive is never taken back to the base (it is given up from the pause screen), and every boss is a place to
  // spend the dive's bits
  if (isArcade()) {
    makeTerminal(cx, cz - 2, COLOR.lime, t('boss.terminal'));
    return;
  }
  makePortal(cx - 6, cz - 2, COLOR.cyan, 'extract', t('boss.extract'));
  if (isMilestone(tier)) makeTerminal(cx, cz - 2, COLOR.lime, t('boss.terminal'));
}
// a beaten boss room's gate, at (cx, cz) in the middle of the room: back to the hall, where the run goes on
export function putRoomGates(cx: number, cz: number) {
  makePortal(cx, cz - 2, COLOR.cyan, 'hall', t('boss.toHall'));
}
