import type { Boss } from '../data/types.ts';
import { setMusic, sfx } from '@engine/audio/index.ts';
import { level } from '../world/levelState.ts';
import { screenFx } from '../ui/hud.ts';
import * as THREE from 'three';
import { enemies, removeEnemyMesh, eBullets, setBoss, dropBits, addPickup } from '../world/entities.ts';
import { inArena, bossDifficulty } from '../actors/bosses/common.ts';
import { burst } from '@engine/render/index.ts';
import { clearPool } from '@engine/world/index.ts';
import { query, el, track, t } from '@engine/core/index.ts';
import { run } from '../actors/player.ts';
import { stageInfo, tierLabel } from '../core/stages.ts';
import { BOSS_TUNE } from '../data/bosses.ts';
import { rollWeapon } from '../actors/weapons.ts';
import {
  recordBossKill,
  recordPeak,
  openShortcut,
  recordTitanClear,
  recordEndlessTitan,
  recordBossRoomBeaten,
  allBossRoomsBeaten,
} from '../core/progress.ts';
import { save, isArcade, persist } from '../core/save.ts';
import { toast } from '@engine/ui/index.ts';
import { RUN_KINDS } from './runKind.ts';
import { makePortal } from '../world/portals.ts';
import { COLOR } from '../data/colors.ts';
import { bossAreaOn } from '../core/bossArea.ts';
import { progressOf } from '../core/rules.ts';
import { endRun } from './run.ts';
import { checkpoint } from './checkpoint.ts';
import { onBossDown } from './events.ts';
import { putRoomGates, putBossGates } from './bossGates.ts';
import { BOSS_ROOM_ORDER } from '../data/bossRooms.ts';

// A boss is down: the arena is cleared, and the rewards, the records and the ways on come

const BOSS_WEAPON_ROLL_PER_PROGRESS = 0.03; // added to the weapon's lucky roll for each point of progress
const BOSS_WEAPON_LUCKY_ABOVE = 0.9; // a lucky roll above this raises the weapon's minimum rarity
const BOSS_WEAPON_MIN_RARITY = 1; // minimum rarity of the weapon (index into RARITY: 1 = ★★)
const BOSS_WEAPON_LUCKY_RARITY = 2; // minimum rarity on a lucky roll (★★★)
const BOSS_WEAPON_PROGRESS_BONUS = 2; // the weapon is rolled as if this many progress points deeper
const BOSS_BEATEN_TOAST_MS = 2600; // the "beaten n/8" toast (ms)
const TITAN_CLEARED_TOAST_MS = 4200; // the toast for the first time TITAN is down (ms)
// the fight is over: music, shake and sound, then clear the minions, bullets and shockwaves left in the arena
function clearBattle(e: Boss) {
  setMusic(level.biome.code);
  screenFx.shake = 0.6;
  sfx('bigboom');
  if (e.beams)
    e.beams.forEach((b: THREE.Object3D) => {
      b.visible = false;
    });
  enemies.forEach(o => {
    if (!o.dead && !o.boss && inArena(o)) {
      o.dead = true;
      burst(o.x, o.mesh.position.y, o.z, o.def.color, 10, 7, 0.6);
      removeEnemyMesh(o);
    }
  });
  clearPool(eBullets);
  query('wave').forEach(w => {
    w.dead = true;
  }); // a shockwave still spreading must not kill the player after the win
}
function hideBossBar() {
  el('#bossBar').hidden = true;
  setBoss(null);
}
// progress: progressOf(run.stage)
function giveBossRewards(e: Boss, progress: number) {
  run.bosses = run.bosses || [];
  run.bosses.push(e.kind);
  track('boss_defeated', { target: e.kind, level: stageInfo(run.stage).tier + 1 });
  dropBits(e.x, e.z, BOSS_TUNE.bits * BOSS_TUNE.bitsKept * bossDifficulty());
  addPickup('chip', e.cx, e.cz + 4);
  addPickup('kit', e.cx + 2, e.cz + 5);
  const roll = Math.random() + progress * BOSS_WEAPON_ROLL_PER_PROGRESS;
  const minRarity = roll > BOSS_WEAPON_LUCKY_ABOVE ? BOSS_WEAPON_LUCKY_RARITY : BOSS_WEAPON_MIN_RARITY;
  addPickup('weapon', e.cx - 2, e.cz + 5, { w: rollWeapon(progress + BOSS_WEAPON_PROGRESS_BONUS, minRarity) });
}
// the kill counts toward the save: deepest depth, the next shortcut
function recordBossProgress(tier: number) {
  recordBossKill();
  const newTier = tier + 1;
  recordPeak(newTier);
  const opens = newTier > save.shortcut;
  if (opens) openShortcut(newTier);
  // ARCADE: no gate back to base and no start depth to choose (putBossGates), only the terminal and the way on
  if (isArcade()) toast(t('boss.arcadeNext'), 3200);
  else if (opens) toast(t('boss.shortcut', { tier: tierLabel(newTier) }), 4200);
  else toast(t('boss.choose'), 3200);
  persist();
}
export function bossDown(e: Boss) {
  e.onDown?.();
  clearBattle(e);
  if (!RUN_KINDS[run.kind].rewards) {
    // practice: no rewards, no progress; just a way home
    makePortal(e.cx, e.cz - 2, COLOR.cyan, 'extract', t('boss.toBase'));
    hideBossBar();
    run.cleared = true;
    toast(t('boss.practiceWon'), 2600);
    return;
  }
  const tier = stageInfo(run.stage).tier;
  // TITAN, the boss area's last boss: its clear stays in the save and the depth's shortcut opens as for any boss. The
  // room beaten records are for the eight rooms, so TITAN does not touch them
  if (e.kind === 'titan' && bossAreaOn() && stageInfo(run.stage).area && run.area?.at === 'room') {
    // ARCADE: TITAN is the end of the dive. The clear stays in the save; the dive's own gains do not (flow/run.ts endRun)
    if (isArcade()) {
      const first = !save.records.cleared;
      recordTitanClear();
      hideBossBar();
      if (first) giveBossRewards(e, progressOf(run.stage));
      else {
        dropBits(e.x, e.z, BOSS_TUNE.bits * BOSS_TUNE.bitsKept * bossDifficulty());
        track('boss_defeated', { target: e.kind, level: tier + 1 });
      }
      recordBossKill();
      endRun('clear');
      return;
    }
    const first = !save.records.cleared;
    recordTitanClear();
    recordEndlessTitan(run.time ?? 0);
    onBossDown(); // (the door stays shut in the boss area's one-floor room)
    putRoomGates(e.cx, e.cz);
    hideBossBar();
    recordBossProgress(stageInfo(run.stage).tier);
    // beaten again, as a room's boss: only its bits
    if (first) giveBossRewards(e, progressOf(run.stage));
    else {
      dropBits(e.x, e.z, BOSS_TUNE.bits * BOSS_TUNE.bitsKept * bossDifficulty());
      track('boss_defeated', { target: e.kind, level: tier + 1 });
    }
    // over recordBossProgress's toast: it offers a choice of gates this room does not have
    toast(first ? t('boss.titanCleared') : t('boss.toHall'), TITAN_CLEARED_TOAST_MS);
    checkpoint();
    return;
  }
  // a boss room of the boss area: the same rewards the first time, only its bits after that, and no shortcut (the
  // room beaten is kept in the save, so a death or a resume does not take it back)
  if (bossAreaOn() && stageInfo(run.stage).area && run.area?.at === 'room') {
    const first = recordBossRoomBeaten(run.area.boss);
    onBossDown(); // (the door stays shut in the boss area's one-floor room)
    putRoomGates(e.cx, e.cz);
    if (first) {
      giveBossRewards(e, progressOf(run.stage));
      recordBossKill();
      toast(
        allBossRoomsBeaten()
          ? t('boss.titanOpen')
          : t('boss.beatenCount', { n: save.records.bossArea?.beaten.length ?? 0, max: BOSS_ROOM_ORDER.length }),
        BOSS_BEATEN_TOAST_MS,
      );
    } else {
      dropBits(e.x, e.z, BOSS_TUNE.bits * BOSS_TUNE.bitsKept * bossDifficulty());
      track('boss_defeated', { target: e.kind, level: tier + 1 });
    }
    hideBossBar();
    checkpoint();
    return;
  }
  giveBossRewards(e, progressOf(run.stage));
  putBossGates(e.cx, e.cz, tier);
  onBossDown();
  hideBossBar();
  recordBossProgress(tier);
}
