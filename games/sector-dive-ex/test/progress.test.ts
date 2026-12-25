// Smoke test for Sector Dive Extended, the run's progress: depth, milestones, levels, the checkpoint, save and resume. Boots the game page (setup.ts) once for this file (bootGame) and runs it through the real loop by hand.
// Each test makes the state it needs; the file passes on its own and in any order (the dice are seeded where a test depends on them).
import { beforeAll, expect, test } from 'vitest';
import type { Snapshot } from '../src/data/types.ts';
import { el } from '@engine/core/index.ts';
import { tileIndex } from '@engine/world/index.ts';
import { encodeStore } from '@engine/core/index.ts';
import { setVolumes } from '@engine/audio/index.ts';
import { bgmVolume } from '@engine/audio/audioCore.ts';
import { ENEMY_TUNE } from '../src/data/enemies.ts';
import { WEAPONS } from '../src/data/weapons.ts';
import {
  DEPTH_SCALE,
  LEVEL_DMG_MUL,
  PER,
  UPGRADES,
  enemyGrowth,
  isMilestone,
  levelCost,
  milestoneBelow,
} from '../src/data/progress.ts';
import { openLevelUp } from '../src/screens/levelup.ts';
import {
  basicW,
  defaultSave,
  devSetArcade,
  exportSave,
  importProblem,
  importSave,
  milestoneAtOrAbove,
  persist,
  save,
} from '../src/core/save.ts';
import {
  levelOf,
  nextLevelCost,
  progressOf,
  readiness,
  readinessScore,
  sellValue,
  startDmgMul,
} from '../src/core/rules.ts';
import { equipWeapon } from '../src/core/progress.ts';
import { level } from '../src/world/levelState.ts';
import { makeTerminal } from '../src/world/portals.ts';
import { currentWeapon, player, run } from '../src/actors/player.ts';
import { applyLevelPoint } from '../src/actors/playerBuild.ts';
import { newWeapon, shotDamage } from '../src/actors/weapons.ts';
import { difficultyAt, stageLabel } from '../src/core/stages.ts';
import { endRun, nextStage, startRun, startStage, useLink } from '../src/flow/run.ts';
import { goBase, suspendRun } from '../src/flow/home.ts';
import { BUILDING_V, building, setBuilding } from '../src/world/building.ts';
import { setState, show, state } from '../src/flow/state.ts';
import { checkpoint } from '../src/flow/checkpoint.ts';
import { discardSuspended, resumeRun } from '../src/flow/suspend.ts';
import { renderBase, showTab } from '../src/screens/base.ts';
import { update } from '../src/flow/update.ts';
import { stateIs, tick, bootGame, goToFloor } from './helpers.ts';

beforeAll(bootGame);

test('progress: depth start = depth*5*DEPTH_SCALE, boss = depth*5*DEPTH_SCALE+4 regardless of PER', () => {
  startRun();
  tick(5);
  if (
    progressOf(0) !== 0 ||
    progressOf(PER - 1) !== 4 ||
    progressOf(PER) !== 5 * DEPTH_SCALE ||
    stageLabel(PER - 1) !== 'D1 BOSS' ||
    stageLabel(PER) !== 'D2 1/' + (PER - 1)
  )
    throw new Error('prog/label ' + [progressOf(PER - 1), progressOf(PER), stageLabel(PER - 1), stageLabel(PER)]);
});
test('depth scale: a new depth 12 has the enemy health the old depth 24 had', () => {
  // the health curve is per old depth: the start of old depth 24 is 24 depths in
  expect(difficultyAt(12 * PER), 'new depth 12').toBeCloseTo(ENEMY_TUNE.hpMul * enemyGrowth(24), 9);
});
test('milestones: dying goes back to the last one passed, coming back keeps the depth; old mods are paid back', () => {
  if ([0, 1, 2, 3, 4, 5, 24, 26].map(milestoneBelow).join() !== '0,0,0,3,3,3,24,24') throw new Error('milestones');
  const keepS = [save.shortcut, save.startTier];
  save.shortcut = 11;
  save.startTier = 11;
  startRun();
  endRun('dead');
  const dead = [save.shortcut, save.startTier];
  save.shortcut = 11;
  save.startTier = 11;
  startRun();
  endRun('extract');
  const back = save.shortcut;
  [save.shortcut, save.startTier] = keepS;
  goBase();
  if (dead.join() !== '9,9' || back !== 11) throw new Error('milestone ' + dead + ' ' + back);
  // a save from before the issue: its base weapons' mods come back as bits (+1 50, +2 75, ★★ 300)
  const old = {
    ...defaultSave(),
    v: undefined,
    stageV: 2,
    levelV: 1,
    supplyV: undefined,
    bits: 5,
    mods: { pistol: { plus: 2, r: 1 } },
  } as Record<string, unknown>;
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code');
  const paid = [save.bits, Object.keys(save.mods).length];
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  if (paid.join() !== [5 + 50 + 75 + 300, 0].join()) throw new Error('mods paid back ' + paid);
});
test('checkpoint: saved at stage start, deleted when the run ends', () => {
  startRun();
  tick(5);
  show(null);
  setState('play');
  if (!save.suspend || save.suspend.run.stage !== run.stage) throw new Error('checkpoint at stage start');
  const bits0 = save.suspend.run.bits;
  run.bits += 999;
  if (save.suspend.run.bits !== bits0) throw new Error('checkpoint changed mid-stage');
  nextStage();
  if (save.suspend.run.stage !== run.stage) throw new Error('checkpoint on next stage');
  endRun('dead');
  if (save.suspend) throw new Error('checkpoint survived the end of the run');
  goBase();
  startRun();
  tick(5); // leave a run going for the next check
});
test('checkpoint: a deep copy, so progress after the stage start stays out of it', () => {
  startRun();
  tick(5);
  if (!save.suspend || !run.bld) throw new Error('checkpoint at stage start');
  const floor = run.bld.floor,
    perks0 = save.suspend.run.perks.length,
    cleared0 = JSON.stringify(save.suspend.run.bld!.cleared);
  // progress made in the same stage, after the checkpoint was taken
  run.perks.push('split');
  run.bld.cleared[floor].push(999);
  persist();
  if (save.suspend.run.perks.length !== perks0) throw new Error('a chip taken after the checkpoint went in');
  if (JSON.stringify(save.suspend.run.bld!.cleared) !== cleared0)
    throw new Error('a room cleared after the checkpoint went in');
  resumeRun();
  if (run.perks.length !== perks0) throw new Error('resume kept a chip taken after the checkpoint');
});
test('suspend -> resume -> suspend -> discard', () => {
  // the lowest floor of the building (stage 2 of the depth), reached by one of its stairs or lifts
  run.route = [0];
  run.stage = 0;
  // (a building of its own: one left by an earlier test is of another sector, and built again from its seed for this
  // one it may come out with another number of floors than its state has)
  run.bld = undefined;
  startStage();
  goToFloor(building!.plans.length - 1);
  tick(30);
  const seedWas = run.bld!.seed,
    stageWas = run.stage;
  suspendRun();
  if (!save.suspend || state !== 'base') throw new Error('suspend failed');
  resumeRun();
  tick(60);
  if (run.stage !== stageWas || (save.suspend as Snapshot | null)?.run.stage !== stageWas)
    throw new Error('resume failed');
  if (run.bld!.seed !== seedWas || level.floor !== building!.plans.length - 1 || !level.hall)
    throw new Error('not the same building');
  suspendRun();
  discardSuspended();
  if (save.suspend || !stateIs('result')) throw new Error('discard failed');
});
test('resume: a checkpoint from before the run kinds resumes as a dive', () => {
  startRun();
  tick(5);
  suspendRun();
  if (!save.suspend) throw new Error('no checkpoint');
  const old = save.suspend.run as { kind?: string };
  delete old.kind;
  resumeRun();
  expect(run.kind, 'the old checkpoint is a dive').toBe('dive');
  endRun('abandon');
});
test('wipe: data wipe resets the save', () => {
  goBase();
  save.bits = 999;
  save.up.hp = 3;
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  if (save.bits !== 0 || save.up.hp !== 0 || !el('#dlgWipe').hidden) throw new Error('wipe failed');
});
test('save codes: round trip, a bad code is refused', () => {
  save.bits = 777;
  save.up.dmg = 2;
  persist();
  const code = exportSave();
  save.bits = 1;
  save.up.dmg = 0;
  persist();
  if (!importProblem(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')) || importSave('SDX1:abc.00000000'))
    throw new Error('bad save code accepted');
  if (!importSave(code) || save.bits !== 777 || save.up.dmg !== 2) throw new Error('save code round trip');
  el('#btnExport').click();
  if (el('#savePanel').hidden || !el<HTMLTextAreaElement>('#saveCode').value.startsWith('SDX1:'))
    throw new Error('export panel');
  el('#btnExport').click();
  if (!el('#savePanel').hidden) throw new Error('export panel toggle');
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('save codes: the panel does not offer to overwrite with a code of the other mode', () => {
  const shown = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('#saveBtns [data-save]')].map(b => b.dataset.save!);
  save.bits = 12;
  persist();
  el('#btnImport').click();
  el<HTMLTextAreaElement>('#saveCode').value = encodeStore('SDX1', { ...defaultSave(), bits: 777, mode: 'arcade' });
  document.querySelector<HTMLElement>('#saveBtns [data-save="check"]')!.click();
  expect(shown(), 'no confirmation').not.toContain('go');
  expect(save.bits).toBe(12);
  el<HTMLTextAreaElement>('#saveCode').value = exportSave();
  document.querySelector<HTMLElement>('#saveBtns [data-save="check"]')!.click();
  expect(shown(), "this mode's own code is asked about").toContain('go');
  el('#btnImport').click();
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('readiness: easy at DEPTH 1, harder deeper; levels make it easier', () => {
  // (the yardstick READY_REF_DPS is the plain handgun's damage per second, so DEPTH 1 is easy: a fresh save)
  devSetArcade(false);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  const fresh = [0, 1, 2, 4].map(n => readiness(n));
  if (fresh[0] !== 0) throw new Error('readiness fresh ' + fresh);
  const scores = [0, 1, 2, 4].map(n => readinessScore(n));
  if (scores.some((v, i) => i && v >= scores[i - 1]!)) throw new Error('readiness deeper ' + scores);
  const s0 = readinessScore(2);
  save.up.dmg = 6;
  save.up.hp = 6;
  save.loadout = [basicW('rail'), null];
  const s1 = readinessScore(2);
  if (!(s1 > s0)) throw new Error('readiness upgrades ' + s0 + ' ' + s1);
});
test('readiness: ARCADE at DEPTH 10 reads hard against the same yardstick', () => {
  devSetArcade(false);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  devSetArcade(true);
  try {
    const score = readinessScore(9); // DEPTH 10
    // the supply picks are capped at four here too; the handgun's own reads 0.161773 (hard)
    if (Math.abs(score - 0.161773) > 0.001 || readiness(9) !== 3) throw new Error('readiness arcade ' + score);
  } finally {
    devSetArcade(false);
  }
});
test('level: one price for every point, a little more each level; armour and output have no cap', () => {
  // (a checkpoint of a dive in progress locks the level rows, so the dive the file began with is ended first)
  goBase();
  startRun();
  tick(2);
  endRun('abandon');
  const keepUp = { ...save.up },
    keepBits = save.bits;
  if (levelCost(0) !== 80 || !(levelCost(1) > levelCost(0)) || levelCost(10) !== Math.round(80 * 1.2 ** 10))
    throw new Error('level cost');
  for (const id of ['hp', 'dmg']) if (isFinite(UPGRADES.find(u => u.id === id)!.max)) throw new Error('capped ' + id);
  // two levels from the base: the same price on any row, the next one dearer; the points go where they were put
  for (const k of Object.keys(save.up)) save.up[k] = 0;
  save.bits = 1000;
  goBase();
  showTab('up');
  renderBase();
  const c0 = nextLevelCost();
  document.querySelector<HTMLButtonElement>('[data-up="hp"]')!.click();
  const c1 = nextLevelCost();
  document.querySelector<HTMLButtonElement>('[data-up="dmg"]')!.click();
  const got = [save.up.hp, save.up.dmg, levelOf(), save.bits];
  // a point with a cap reached cannot be bought
  save.up.choice = 1;
  renderBase();
  const full = document.querySelector<HTMLButtonElement>('[data-up="choice"]')!.disabled;
  Object.assign(save.up, keepUp);
  save.bits = keepBits;
  renderBase();
  if (got.join() !== [1, 1, 2, 1000 - c0 - c1].join() || !(c1 > c0) || !full) throw new Error('level buy ' + got);
});
test('level: none while a dive is suspended; the chip offers keep the count the dive set out with', () => {
  const keepUp = { ...save.up },
    keepBits = save.bits;
  goBase();
  startRun();
  const set = run.choice;
  save.up.choice = 1; // as if bought at the base while this dive was out
  const live = run.choice;
  endRun('abandon');
  save.up.choice = keepUp.choice;
  // a suspended dive: the rows cannot be bought, and a click does nothing
  save.bits = 1000;
  save.suspend = { run: { stage: 0, route: [0] }, P: {} } as unknown as typeof save.suspend;
  goBase();
  showTab('up');
  renderBase();
  const btn = document.querySelector<HTMLButtonElement>('[data-up="hp"]')!,
    off = btn.disabled;
  btn.disabled = false;
  btn.click();
  const hp = save.up.hp;
  save.suspend = null;
  Object.assign(save.up, keepUp);
  save.bits = keepBits;
  renderBase();
  if (set !== (keepUp.choice || 0) || live !== set || !off || hp !== keepUp.hp)
    throw new Error('suspended level ' + [set, live, off, hp]);
});
test("level: a milestone level-up spends the dive's bits, counts at once, and keeps the save's bits", () => {
  const keepUp = { ...save.up },
    keepBits = save.bits;
  goBase();
  startRun();
  tick(2);
  run.bits = 1000;
  const hp0 = player.maxHp,
    cost = nextLevelCost();
  openLevelUp();
  const open = stateIs('perk') && el('#scrPerk').dataset.mode === 'level';
  document.querySelector<HTMLButtonElement>('#perkList [data-level="hp"]')!.click();
  const got = [player.maxHp - hp0, 1000 - run.bits, save.up.hp! - (keepUp.hp || 0), save.bits === keepBits];
  el('#perkDone').click();
  const closed = stateIs('play');
  endRun('abandon');
  Object.assign(save.up, keepUp);
  save.bits = keepBits;
  persist();
  if (!open || !closed || got.join() !== [15, cost, 1, true].join()) throw new Error('milestone level ' + got);
  if (![3, 6, 9, 24].every(isMilestone) || isMilestone(4) || isMilestone(0)) throw new Error('isMilestone');
});
test('level: a point in output multiplies the damage, apart from the chips (so it counts as much with many chips)', () => {
  const keepUp = { ...save.up };
  goBase();
  startRun();
  tick(2);
  const w = currentWeapon(),
    def = WEAPONS[w.id]!,
    dmg0 = shotDamage(def, w);
  applyLevelPoint(player, 'dmg');
  const one = shotDamage(def, w) / dmg0;
  player.dmgMul += 10; // a deep dive's chips
  const many = shotDamage(def, w);
  applyLevelPoint(player, 'dmg');
  const oneMore = shotDamage(def, w) / many;
  endRun('abandon');
  Object.assign(save.up, keepUp);
  expect(one).toBeCloseTo(LEVEL_DMG_MUL, 9);
  expect(oneMore, 'with chips, a point is worth the same').toBeCloseTo(LEVEL_DMG_MUL, 9);
  expect(startDmgMul(10)).toBeCloseTo(Math.pow(LEVEL_DMG_MUL, 10), 9);
});
test("level: a milestone's terminal opens on stepping onto it, sells the bag's weapons, and not again until stepped off", () => {
  goBase();
  startRun();
  tick(5);
  const bits0 = run.bits;
  const w = newWeapon('smg', 0);
  player.bag[0] = w;
  makeTerminal(player.x, player.z, 0xffffff, '');
  tick(90);
  const underfoot = stateIs('play');
  player.x += 3;
  tick(2);
  player.x -= 3;
  update(1 / 60);
  const open = stateIs('perk') && el('#scrPerk').dataset.mode === 'level' && !el('#sellList').hidden;
  const closeInHead = !!document.querySelector('#scrPerk .cardhead #perkDone') && !el('#perkDone').hidden;
  document.querySelector<HTMLButtonElement>('#sellList [data-sell="0"]')!.click();
  const sold = [run.bits - bits0 === sellValue(w), player.bag[0] === null, el('#sellList').hidden];
  el('#perkDone').click();
  update(1 / 60);
  const stays = stateIs('play');
  endRun('abandon');
  if (!underfoot) throw new Error('terminal opened underfoot');
  if (!open) throw new Error('terminal did not open');
  if (!closeInHead) throw new Error('terminal close is not in the card head');
  if (sold.join() !== [true, true, true].join()) throw new Error('terminal sell ' + sold);
  if (!stays) throw new Error('terminal opened again without stepping off');
});
test("level: the terminal's sell all asks once, then sells the whole bag from the head", () => {
  goBase();
  startRun();
  tick(2);
  const bits0 = run.bits;
  const a = newWeapon('smg', 0),
    b = newWeapon('launcher', 0);
  player.bag[0] = a;
  player.bag[1] = b;
  const total = sellValue(a) + sellValue(b);
  openLevelUp();
  const all = el('#sellAll');
  const before = all.textContent;
  const shown = !all.hidden && !!before?.includes(String(total));
  all.click();
  const armed = run.bits === bits0 && player.bag[0] === a && player.bag[1] === b && all.textContent !== before;
  all.click();
  const sold = [run.bits - bits0 === total, player.bag.every(w => !w), all.hidden];
  el('#perkDone').click();
  openLevelUp();
  const empty = el('#sellAll').hidden;
  el('#perkDone').click();
  endRun('abandon');
  if (!shown) throw new Error('sell all is not shown with its total');
  if (!armed) throw new Error('one click sold the bag');
  if (sold.join() !== [true, true, true].join()) throw new Error('sell all ' + sold);
  if (!empty) throw new Error('sell all is shown with an empty bag');
});
test("level: a starting chip bought at a terminal is picked without the terminal's parts, then the terminal is back", () => {
  const keepUp = { ...save.up },
    keepBits = save.bits;
  goBase();
  startRun();
  tick(2);
  run.bits = 1e9;
  player.bag[0] = newWeapon('smg', 0);
  openLevelUp();
  document.querySelector<HTMLButtonElement>('#perkList [data-level="chip"]')!.click();
  const picking = [
    stateIs('perk'),
    el('#scrPerk').dataset.mode === '',
    el('#sellList').hidden,
    el('#sellHead').hidden,
    el('#perkDone').hidden,
    el('#levelNote').hidden,
    !!document.querySelector('#perkList [data-perk]'),
  ];
  document.querySelector<HTMLButtonElement>('#perkList [data-perk]')!.click();
  const back = [
    stateIs('perk'),
    el('#scrPerk').dataset.mode === 'level',
    !el('#sellList').hidden,
    !el('#perkDone').hidden,
  ];
  el('#perkDone').click();
  endRun('abandon');
  Object.assign(save.up, keepUp);
  save.bits = keepBits;
  persist();
  if (!picking.every(Boolean)) throw new Error('chip pick at the terminal ' + picking);
  if (!back.every(Boolean)) throw new Error('back at the terminal ' + back);
});
test('level: a save from before it has the reboot folded into its points', () => {
  const old = {
    ...defaultSave(),
    v: undefined,
    stageV: 2,
    supplyV: 1,
    levelV: undefined,
    up: { hp: 2, dmg: 1, spd: 0, dash: 0, stam: 0, gain: 0, kit: 0, chip: 0 },
    pres: { count: 3, pts: 2, up: { gain: 1, hp: 3, funds: 1, relic: 0, choice: 1, dmg: 8, vit: 0 } },
    canReboot: true,
    bits: 5,
  } as Record<string, unknown>;
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code');
  const got = [save.up.hp, save.up.dmg, save.up.choice, save.v, 'pres' in save, save.bits];
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  // (armour 2 + its +10 HP x 3 = 2 points; output 1 + its +5% x 8 = 5 points)
  if (got.join() !== [4, 6, 1, 2, false, 5].join()) throw new Error('old save ' + got);
});
test('readiness: a strong loadout still gets harder the deeper you start', () => {
  const strong = { weapons: [{ id: 'shotgun', r: 2, plus: 37, opts: [] }], dmg: 1.48, hp: 200 };
  const deep = [6, 9, 13, 19].map(n => readinessScore(n, strong));
  if (deep.some((v, i) => i && v >= deep[i - 1]!)) throw new Error('readiness deep ' + deep.map(v => v.toFixed(2)));
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('resume: a run saved on a building laid out another way goes on at the same step of the route', () => {
  goBase();
  startRun();
  tick(5);
  useLink(0);
  tick(5);
  const route = building!.route,
    arrive = building!.links[0]!;
  expect(run.bld!.step).toBe(1);
  // the checkpoint as an older layout left it: no version, the stairwell or lift it came by and the rooms out of range
  const saved = (save.suspend as Snapshot | null)!.run.bld!;
  delete saved.v;
  saved.at = 99;
  saved.cleared = saved.cleared.map(() => [98, 99]);
  saved.seen = ['broken'];
  suspendRun();
  setBuilding(null);
  resumeRun();
  tick(5);
  const st = run.bld!;
  expect(st.v).toBe(BUILDING_V);
  expect([st.step, st.floor, level.floor]).toEqual([1, route[1], route[1]]);
  expect(tileIndex(player.x, player.z), 'where the first step of the route lets the player off').toBe(arrive.b);
  // the top floor counts as done: every room, so its rooms give no chips again; the floor played now is not entered yet
  expect(st.cleared[0]!.length).toBe(building!.plans[0]!.gen.rooms.length);
  expect(st.visited[0]).toBe(true);
  expect(st.cleared[route[1]!]).toEqual([]);
  expect(
    level.roomCount.some(n => n > 0),
    'the floor has its enemies',
  ).toBe(true);
  expect(
    building!.plans.filter((_, floor) => floor !== route[1]).every(p => p.seen.every(v => v === 0)),
    'the map starts unexplored (but where the player stands now)',
  ).toBe(true);
});
test('records: a current save keeps its records, and an older save gets the defaults', () => {
  const code = encodeStore('SDX1', {
    ...defaultSave(),
    v: 2,
    records: { cleared: true, bossArea: { tier: 24, beaten: ['crusher'] } },
  });
  if (!importSave(code)) throw new Error('save code');
  const kept = save.records;
  if (save.v !== 2 || !kept.cleared || kept.bossArea?.tier !== 24 || kept.bossArea?.beaten.join() !== 'crusher')
    throw new Error('records kept ' + JSON.stringify(kept));
  const old = { ...defaultSave(), v: undefined, records: undefined } as Record<string, unknown>;
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code');
  const fresh = save.records;
  if (save.v !== 2 || fresh.cleared || fresh.bossArea !== null)
    throw new Error('records defaults ' + JSON.stringify(fresh));
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('save version 2: depths move to the depth that used to hold the same strength', () => {
  const old = {
    ...defaultSave(),
    v: 1,
    bits: 1234,
    up: { ...defaultSave().up, hp: 3, dmg: 5 },
    loadout: [{ id: 'shotgun', r: 2, plus: 7, basic: false, opts: [] }, null],
    stash: [{ id: 'rail', r: 1, plus: 3 }],
    shortcut: 49,
    startTier: 39,
    peak: 49,
    best: 33 * PER + 2 + 1,
    records: { cleared: false, bossArea: { tier: 49, beaten: ['crusher', 'watcher'] } },
    suspend: {
      run: {
        kind: 'dive',
        stage: 33 * PER + 2,
        kills: 9,
        bits: 77,
        startTier: 33,
        route: [0, 1],
        perks: ['overload'],
        bld: {
          tier: 33,
          seed: 1,
          boss: 'crusher',
          floor: 1,
          floors: 3,
          step: 1,
          at: 0,
          cleared: [[], [], []],
          ld: 0,
          visited: [true, false, false],
        },
      },
      P: { hp: 50 },
    },
  } as Record<string, unknown>;
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code');
  const moved = [
    save.shortcut,
    save.startTier,
    save.peak,
    save.best,
    save.records.bossArea?.tier,
    save.records.bossArea?.beaten.join(),
  ];
  const kept = [
    save.bits,
    save.up.hp,
    save.up.dmg,
    save.loadout[0]?.id,
    save.loadout[0]?.plus,
    save.stash.length,
    save.v,
  ];
  expect(moved, 'depths halved, the stage within a depth kept').toEqual([24, 19, 24, 67, 24, 'crusher,watcher']);
  expect(kept, 'bits, levels and weapons stay').toEqual([1234, 3, 5, 'shotgun', 7, 1, 2]);
  const sn = save.suspend!;
  expect(
    [Math.floor(sn.run.stage / PER), sn.run.stage % PER, sn.run.startTier, 'bld' in sn.run],
    'the checkpoint moves too and drops its building',
  ).toEqual([16, 2, 16, false]);
  // a boss area between milestones rounds up to the next one (old 54 -> 27; old 59 -> 29 -> 30)
  old.records = { cleared: false, bossArea: { tier: 54, beaten: [] } };
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code 2');
  expect(save.records.bossArea?.tier, 'a boss area stays on a milestone').toBe(27);
  old.records = { cleared: false, bossArea: { tier: 59, beaten: [] } };
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code 3');
  expect(save.records.bossArea?.tier, 'a boss area rounds up to a milestone').toBe(30);
  expect([0, 1, 2, 3, 4].map(milestoneAtOrAbove), 'the first milestone at or above').toEqual([3, 3, 3, 3, 6]);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});

test('sell value: the flat price up shallow, a share of a depth bits where the + value drops deep down', () => {
  const w = (plus: number) => ({ id: 'shotgun', r: 2, plus, opts: ['dmg', 'rate'] });
  const flat = (plus: number) => Math.round(8 + WEAPONS.shotgun!.cost * 0.06 + 55 + plus * 10 + 40);
  expect(sellValue(w(0)), 'no + value: the flat price').toBe(flat(0));
  expect(sellValue(w(5)), 'shallow: the flat price is more').toBe(flat(5));
  expect(sellValue(w(150)), 'deep: far over the flat price').toBeGreaterThan(flat(150) * 100);
  expect(sellValue(w(150)), 'deeper sells for more').toBeGreaterThan(sellValue(w(100)));
});

test('level: one bought at a terminal is paid for in the checkpoint too: a resume does not give the bits back', () => {
  goBase();
  startRun();
  tick(2);
  run.bits = 1000;
  checkpoint();
  const cost = nextLevelCost(),
    level0 = levelOf();
  openLevelUp();
  document.querySelector<HTMLButtonElement>('#perkList [data-level="dmg"]')!.click();
  el('#perkDone').click();
  const power = player.lvlDmg;
  suspendRun();
  resumeRun();
  expect(levelOf(), 'the level is kept').toBe(level0 + 1);
  expect(run.bits, 'and its bits are spent').toBe(1000 - cost);
  expect(player.lvlDmg, 'the player keeps what it gave').toBeCloseTo(power, 9);
  // a starting chip: the chip picked is in the checkpoint as well
  run.bits = 1000;
  const chips = run.perks.length;
  openLevelUp();
  document.querySelector<HTMLButtonElement>('#perkList [data-level="chip"]')!.click();
  document.querySelector<HTMLButtonElement>('#perkList [data-perk]')!.click();
  el('#perkDone').click();
  expect(run.perks.length).toBeGreaterThan(chips);
  const picked = run.perks.length;
  suspendRun();
  resumeRun();
  expect(run.perks.length, 'the chip bought is kept').toBe(picked);
  endRun('abandon');
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('level: a basic weapon is not sold at a terminal (every dive is handed a new one for nothing)', () => {
  goBase();
  startRun();
  tick(2);
  const basic = newWeapon('launcher', 2, true, 141),
    found = newWeapon('smg', 0);
  player.bag = [basic, null, null, null];
  openLevelUp();
  expect([el('#sellList').hidden, el('#sellAll').hidden], 'nothing to sell').toEqual([true, true]);
  el('#perkDone').click();
  player.bag = [basic, found, null, null];
  const bits0 = run.bits;
  openLevelUp();
  expect(document.querySelectorAll('#sellList [data-sell]').length, 'only the found one').toBe(1);
  el('#sellAll').click();
  el('#sellAll').click();
  expect(run.bits - bits0, 'sell all').toBe(sellValue(found));
  expect(player.bag, 'the basic one stays').toEqual([basic, null, null, null]);
  el('#perkDone').click();
  endRun('abandon');
});
test('broken save: what cannot be read is dropped, the rest is kept, and the base opens', () => {
  const run0 = { kind: 'dive', stage: 4, kills: 0, bits: 0, startTier: 0, route: [0, 1], perks: [] },
    good = { id: 'smg', r: 1, plus: 3, opts: [] };
  const load = (part: Record<string, unknown>) => {
    if (!importSave(encodeStore('SDX1', { v: 2, bits: 5, ...part }))) throw new Error('save code');
    renderBase();
    return save;
  };
  for (const k of ['up', 'unlocked', 'bossSeen', 'settings', 'records', 'loadout', 'stash', 'suspend', 'challenge'])
    expect(load({ [k]: null }).bits, `${k}: nothing`).toBe(5);
  expect(load({ bits: 'many' }).bits, 'bits that are no number').toBe(0);
  expect(load({ up: { hp: 'x', dmg: 3 } }).up, 'a level that is no number').toMatchObject({ hp: 0, dmg: 3 });
  expect(load({ stash: [null, { id: 'gone', r: 0 }, { id: 'smg', r: 9 }, good] }).stash).toEqual([good]);
  expect(load({ loadout: [{ id: 'gone', r: 0 }, good] }).loadout).toEqual([basicW('pistol'), good]);
  expect(load({ records: { endless: [null] } }).records.endless).toEqual([]);
  for (const suspend of [
    {},
    { run: run0 },
    { run: { ...run0, route: [] }, P: {} },
    { run: { ...run0, route: [99] }, P: {} },
    { run: { ...run0, stage: null }, P: {} },
    { run: run0, P: { weapons: [{ id: 'gone', r: 0 }, null] } },
    { run: run0, P: { bag: 4 } },
  ])
    expect(load({ suspend }).suspend, JSON.stringify(suspend)).toBeNull();
  expect(load({ suspend: { run: run0, P: { hp: 50, maxHp: 100 } } }).suspend, 'one that can be read').not.toBeNull();
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('save version 2: a dive suspended in the boss area stays in it when the depth is rounded up', () => {
  const old = {
    ...defaultSave(),
    v: 1,
    shortcut: 27,
    records: { cleared: false, bossArea: { tier: 27, beaten: ['watcher'] } },
    suspend: {
      run: {
        kind: 'dive',
        stage: 27 * PER,
        kills: 0,
        bits: 0,
        startTier: 27,
        route: [0, 1],
        perks: [],
        area: { at: 'hall' },
      },
      P: { hp: 50 },
    },
  } as Record<string, unknown>;
  if (!importSave(encodeStore('SDX1', old))) throw new Error('old save code');
  expect(save.records.bossArea?.tier).toBe(15);
  expect(save.suspend!.run.stage).toBe(15 * PER);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('suspend: a stash weapon equipped at the base meanwhile is back in the stash after coming home', () => {
  goBase();
  startRun();
  tick(2);
  suspendRun();
  const mine = newWeapon('rail', 2, false, 9);
  save.stash = [];
  equipWeapon(0, mine);
  resumeRun();
  endRun('extract');
  expect(save.loadout[0]!.id, 'what the dive came home with').toBe('pistol');
  expect(save.stash, 'not lost').toContain(mine);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
});
test('full wipe: the volumes go back at once', () => {
  goBase();
  setVolumes(0, 0);
  el('#btnWipe').click();
  el('#btnWipeGo').click();
  expect(bgmVolume).toBe(defaultSave().settings.bgm);
});
