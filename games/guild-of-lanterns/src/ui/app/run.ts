// The fight's start and settle: a battle, a trial dive or the guild's dive begins from the build screen, and every floor
// or match ends here with its reward and its result frame. The screens are drawn in navigation.ts and the files it
// calls, so this file calls those one way; the playback and the dive in progress come from runtime.ts.
import { sfx } from '@engine/audio/index.ts';
import { el, pct, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { DIVE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { SFX_GAP } from '../../data/sfx.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import {
  deployedMembers,
  finishArenaMatch,
  memberRank,
  memberRuleAllowed,
  startArenaBattle,
  type GuildProgress,
} from '../../logic/arena.ts';
import { battleResult, createBattle, type BattleEvent, type BattleRun } from '../../logic/battle.ts';
import {
  createDive,
  diveResult,
  finishFloor,
  startDiveBattle,
  type DiveFloor,
  type DiveState,
  type GuildDive,
} from '../../logic/dive.ts';
import {
  createGuildDive,
  clearSettledDives,
  finishGuildDiveFloor,
  guildBatchResult,
  launchGuildDives,
  startGuildDiveBattle,
} from '../../logic/guildDive.ts';
import { diveCarryAmount } from '../../logic/guild/carry.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { formatRetreat } from '../screens/departure.ts';
import { showFightTab } from '../screens/fight.ts';
import { leagueMatchIndexes } from '../../data/leagues.ts';
import { showClearIfWon } from '../screens/guild.ts';
import {
  clearResultLossReason,
  closeRewardReveal,
  revealExampleAt,
  showArenaResult as paintArenaResult,
  showBattleResult,
  showDiveResult as paintDiveResult,
  showGuildBatchResult,
  showGuildDiveResult as paintGuildDiveResult,
} from '../screens/result.ts';
import { closeResultFrame, hideResultFrame, reopenResultFrame } from '../result/frame.ts';
import { prepareFightActions } from '../result/actions.ts';
import { batchDiveResultModel, diveResultModel, guildDiveResultModel } from '../result/diveModel.ts';
import { arenaResultModel, battleResultModel } from '../result/battleModel.ts';
import { markPartUsed } from '../screens/rules.ts';
import { paintWatchMark, paintWatchRun } from '../screens/watch.ts';
import { openGuild, renderLocation } from './navigation.ts';
import { renderFightSeats } from './fightScreen.ts';
import { renderArena } from './buildScreen.ts';
import { renderHits, renderParty } from './buildEdit.ts';
import { hideBox, resetBattle, updateSkipToResult } from './playback.ts';
import { activeParts, activeRules, memberConditionFor } from './party.ts';
import {
  currentOpponents,
  dungeonId,
  isArenaMode,
  isDiveMode,
  isDungeonMode,
  nextLeagueMatch,
  sceneNow,
  selectedLeagueData,
} from './mode.ts';
import { playFloorSfx, playJingle, syncMusic } from './music.ts';
import {
  currentDive,
  currentGuildDive,
  fightSession,
  focusedGuildParty,
  guildPlayback,
  guildPlaybacksList,
  setCurrentDive,
  setCurrentGuildDive,
  setFocusedGuildParty,
  setGuildPlayback,
  setWatchVisible,
  stageField,
} from './runtime.ts';
import {
  arenaMatch,
  diveDungeon,
  divePartyId,
  divePickSeats,
  divePicks,
  diveRetreat,
  guildArena,
  lastArenaMatch,
  pageData,
  setArenaMatch,
  setDiveDungeon,
  setDivePartyId,
  setLastArenaMatch,
  setPageMode,
  setReplaying,
  setScreen,
} from './state.ts';
import type { FightSession, Speed } from '../fight/session.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The setup the last battle started from, kept so a loss reason can replay the same battle without settling it again.
type SceneReplay =
  | { kind: 'arena'; arena: GuildProgress; index: number; seed: number }
  | { kind: 'guildDive'; arena: GuildProgress; dive: GuildDive }
  | { kind: 'dive'; dive: DiveState };
let sceneReplay: SceneReplay | null = null;
let reviewingScene = false;

function cloneScene<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// A test decides the seed the next battle starts from, so the run is the same every time. The next battle takes it
// once; after that the page draws its own seeds again. Not used by the game itself.
export function setNextSeedForTest(seed: number | null): void {
  fightSession().setNextSeedForTest(seed);
}

// "Again" is for a battle that has a seed to start from again.
export function updateAgain(): void {
  $<HTMLButtonElement>('glAgain').disabled = fightSession().lastSeed === null;
}

export function startRun(newSeed: boolean): void {
  reviewingScene = false;
  clearResultLossReason();
  // The guild's dive runs once: "Again" never starts it over, so a dive that settled cannot be fought and paid twice.
  if (isDungeonMode() && !newSeed) return;
  // A match with no member who can go out does not start.
  if (isArenaMode() && deployedMembers(guildArena()).length === 0) return;
  setReplaying(!newSeed);
  prepareFightActions(!isDungeonMode());
  showFightTab('party');
  syncMusic(sceneNow());
  if (isArenaMode()) startArenaRun(newSeed);
  else if (isDungeonMode()) startGuildDiveRun(newSeed);
  else if (isDiveMode()) startDive(newSeed);
  else startBattle(newSeed);
  updateSkipToResult();
}

function startArenaRun(newSeed: boolean): void {
  reviewingScene = false;
  setCurrentDive(null);
  const fight = fightSession();
  const seed = fight.takeSeed(newSeed);
  setLastArenaMatch(arenaMatch());
  const arena = guildArena();
  sceneReplay = { kind: 'arena', arena: cloneScene(arena), index: arenaMatch(), seed };
  const run = startArenaBattle(arena, arenaMatch(), seed);
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  fight.begin(run);
  if (fight.speed === 'instant') fight.finish();
  else fight.tick();
}

function startDive(newSeed: boolean): void {
  const fight = fightSession();
  const seed = fight.takeSeed(newSeed);
  const dive = createDive({
    dungeon: dungeonId(),
    seed,
    level: pageData().level,
    retreat: [pageData().retreat],
    partyGambits: pageData().rules,
    fallbacks: pageData().fallbacks,
  });
  setCurrentDive(dive);
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startDiveFloor();
}

function startDiveFloor(): void {
  reviewingScene = false;
  const dive = currentDive();
  if (!dive || dive.end) return;
  const fight = fightSession();
  sceneReplay = { kind: 'dive', dive: cloneScene(dive) };
  const run = startDiveBattle(dive);
  fight.begin(run);
  renderDiveStatus();
  if (fight.speed === 'instant') finishDive();
  else fight.tick();
}

// The guild's dive starts from the departure screen's party, seats and retreat rows. The dive joins the guild's list
// while it runs; the end settles its reward and takes it off the list.
function startGuildDiveRun(newSeed: boolean): void {
  setCurrentDive(null);
  const fight = fightSession();
  const seed = fight.takeSeed(newSeed);
  // The party the list named keeps the members, seats and retreat rows the builder shows, so its card follows an edit.
  const partyId = divePartyId();
  const dive = createGuildDive(guildArena(), {
    dungeon: diveDungeon(),
    seed,
    members: divePicks(),
    seats: divePicks().map(id => divePickSeats()[id] ?? 1),
    retreat: diveRetreat(),
    ...(partyId !== null ? { partyId } : {}),
  });
  if (!dive) {
    openGuild();
    return;
  }
  setCurrentGuildDive(dive);
  writeGuildProgress(guildArena());
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startGuildDiveFloor();
}

export function startGuildDiveFloor(): void {
  reviewingScene = false;
  const dive = currentGuildDive();
  if (!dive || dive.end) return;
  const fight = fightSession();
  const arena = guildArena();
  sceneReplay = { kind: 'guildDive', arena: cloneScene(arena), dive: cloneScene(dive) };
  const run = startGuildDiveBattle(arena, dive);
  fight.begin(run);
  renderGuildDiveStatus();
  if (fight.speed === 'instant') finishGuildDive();
  else fight.tick();
}

// The page makes one playback for each party of a batch, so every party steps and draws on its own; the watch screen
// reads them all and one party's own fight screen reads the focused one.
let batchSessionFactory: ((partyId: string) => FightSession) | null = null;

export function initBatchSessions(create: (partyId: string) => FightSession): void {
  batchSessionFactory = create;
}

// Send the remembered parties out at once, or only the ones the press named. One party keeps the single dive's own
// fight screen and result frame; two or more open the watch screen and end on the batch's one result.
export function startGuildBatch(partyIds?: readonly string[]): void {
  const arena = guildArena();
  const fight = fightSession();
  const wanted = partyIds ? new Set(partyIds) : null;
  const selected = arena.diveParties.filter(party => !wanted || wanted.has(party.id));
  const seeds = selected.map(() => fight.takeSeed(true));
  const dives = launchGuildDives(arena, { partyIds, seeds });
  if (dives.length === 0) {
    openGuild();
    return;
  }
  const first = dives[0]!;
  if (dives.length === 1) {
    startBatchDive(first);
    return;
  }
  startBatchWatch(dives);
}

// One party from the list: the page's own session runs it, as a dive opened from a dungeon's card does.
function startBatchDive(dive: GuildDive): void {
  const fight = fightSession();
  resetBattle();
  setPageMode('dungeon');
  setScreen('fight');
  setDiveDungeon(dive.dungeon);
  setDivePartyId(dive.partyId ?? null);
  setWatchVisible(false);
  setCurrentGuildDive(dive);
  writeGuildProgress(guildArena());
  fight.restoreSeed(dive.seed);
  $('glSeed').textContent = String(dive.seed);
  updateAgain();
  renderLocation();
  startGuildDiveFloor();
}

// The batch: one playback for each party, shown side by side on the watch screen. The speed is the page's one speed, so
// every party takes the same step.
function startBatchWatch(dives: readonly GuildDive[]): void {
  if (!batchSessionFactory) throw new Error('the batch sessions are not ready');
  resetBattle();
  setPageMode('dungeon');
  setScreen('fight');
  setDiveDungeon(dives[0]!.dungeon);
  setDivePartyId(null);
  writeGuildProgress(guildArena());
  const speed = fightSession().speed;
  openBatchPlaybacks(dives, speed);
  renderLocation();
  startBatchPlaybacks(speed);
}

// Every party still out comes back to the watch screen from the floor each one stopped on.
export function resumeGuildBatch(): void {
  if (!batchSessionFactory) throw new Error('the batch sessions are not ready');
  const dives = guildArena().dives.filter(dive => !dive.end);
  if (dives.length < 2) return;
  resetBattle();
  setPageMode('dungeon');
  setScreen('fight');
  setDiveDungeon(dives[0]!.dungeon);
  setDivePartyId(null);
  const speed = fightSession().speed;
  openBatchPlaybacks(dives, speed);
  renderLocation();
  startBatchPlaybacks(speed);
}

function openBatchPlaybacks(dives: readonly GuildDive[], speed: Speed): void {
  dives.forEach((dive, index) => {
    const partyId = dive.partyId ?? `guild-batch-${index + 1}`;
    const session = batchSessionFactory!(partyId);
    session.setSpeed(speed);
    setGuildPlayback({ partyId, dive, session, log: [] });
  });
  setFocusedGuildParty(null);
  setWatchVisible(true);
}

function startBatchPlaybacks(speed: Speed): void {
  if (speed === 'instant') {
    finishGuildBatch();
    return;
  }
  for (const entry of guildPlaybacksList()) startBatchFloor(entry.partyId);
}

// One party's next floor. The session settles the floor through endBatchPartyFloor when its run ends.
function startBatchFloor(partyId: string): void {
  const entry = guildPlayback(partyId);
  if (!entry || entry.dive.end) return;
  const session = entry.session;
  const arena = guildArena();
  sceneReplay = { kind: 'guildDive', arena: cloneScene(arena), dive: cloneScene(entry.dive) };
  const run = startGuildDiveBattle(arena, entry.dive);
  session.begin(run);
  if (focusedGuildParty() === partyId) renderGuildDiveStatus();
  if (session.speed === 'instant') session.finish();
  else session.tick();
}

// One party's floor ended: the dive's reward settles, its card takes the new floor and mark, and its next floor waits.
// The batch's one result waits until every party is home.
export function endBatchPartyFloor(partyId: string, run: BattleRun): void {
  const entry = guildPlayback(partyId);
  if (!entry) return;
  const session = entry.session;
  session.stopTimer();
  const record = finishGuildDiveFloor(guildArena(), entry.dive, run);
  writeGuildProgress(guildArena());
  playFloorSfx(record);
  paintWatchRun(guildArena(), entry, run);
  paintWatchMark(entry);
  if (focusedGuildParty() === partyId) renderGuildDiveStatus();
  if (entry.dive.end) {
    showBatchResult();
    return;
  }
  session.wait(VIEW_TUNE.betweenSec * 1000, () => startBatchFloor(partyId));
}

// "すぐ結果": every party that is still out walks its floors at once, then the batch's result shows.
export function finishGuildBatch(): void {
  for (const entry of guildPlaybacksList()) {
    if (entry.dive.end) {
      paintWatchMark(entry);
      continue;
    }
    entry.session.stopTimer();
    while (!entry.dive.end) {
      const run = startGuildDiveBattle(guildArena(), entry.dive);
      entry.session.runToEnd(run);
      paintWatchRun(guildArena(), entry, run);
      finishGuildDiveFloor(guildArena(), entry.dive, run);
    }
    paintWatchMark(entry);
  }
  writeGuildProgress(guildArena());
  showBatchResult();
}

// The batch's one result, once every party is home. The result frame keeps the totals; the save keeps no per-party
// result after it.
function showBatchResult(): void {
  if (guildArena().dives.length > 0) return;
  const batch = guildBatchResult(guildArena());
  if (!batch) return;
  showGuildBatchResult(batchDiveResultModel(batch));
  clearSettledDives(guildArena());
  writeGuildProgress(guildArena());
}

export function renderGuildDiveStatus(message?: readonly string[]): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  const dive = currentGuildDive();
  if (!dive) {
    box.hidden = true;
    return;
  }
  const lines = [
    ...(message ?? [
      t('dive.status', {
        floorText: dungeonFloorText(dive.dungeon, Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length)),
        total: DUNGEONS[dive.dungeon].floors.length,
      }),
    ]),
    t('dive.carry', { n: diveCarryAmount(dive), max: DIVE_TUNE.carryCapacity }),
  ];
  for (const text of lines) {
    const line = document.createElement('div');
    line.textContent = text;
    box.append(line);
  }
  box.hidden = false;
}

function renderDiveStatus(message?: readonly string[]): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  const dive = currentDive();
  if (!dive) {
    box.hidden = true;
    return;
  }
  const lines = message ?? [
    t('dive.status', {
      floorText: dungeonFloorText(dive.dungeon, Math.min(dive.floorIndex + 1, dive.floors.length)),
      total: dive.floors.length,
    }),
  ];
  for (const text of lines) {
    const line = document.createElement('div');
    line.textContent = text;
    box.append(line);
  }
  box.hidden = false;
}

function startBattle(newSeed: boolean): void {
  setCurrentDive(null);
  const fight = fightSession();
  const seed = fight.takeSeed(newSeed);
  const run = createBattle({
    encounter: pageData().encounter,
    seed,
    level: pageData().level,
    partyGambits: pageData().rules,
    fallbacks: pageData().fallbacks,
  });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  fight.begin(run);
  if (fight.speed === 'instant') fight.finish();
  else fight.tick();
}

function endArenaMatch(run: BattleRun): void {
  const index = arenaMatch();
  const result = battleResult(run);
  const settle = finishArenaMatch(guildArena(), index, run);
  publishHits();
  // Every match raises the mastery of who played, so the save takes the result even when the match is lost.
  writeGuildProgress(guildArena());
  if (settle.won) {
    const indexes = leagueMatchIndexes(selectedLeagueData());
    if (settle.advanced && indexes.includes(guildArena().cleared)) setArenaMatch(guildArena().cleared);
    renderArena();
    renderParty();
  }
  showArenaResult(result, settle);
  showClearIfWon(() => playJingle('clear', sceneNow()));
}

function showArenaResult(result: ReturnType<typeof battleResult>, settle: ReturnType<typeof finishArenaMatch>): void {
  const last = lastArenaMatch();
  const match = last === null ? null : ARENA_MATCHES[last];
  const next = settle.won ? nextLeagueMatch() : null;
  const nextMatch = next === null ? null : ARENA_MATCHES[next];
  paintArenaResult(
    arenaResultModel({
      arena: guildArena(),
      result,
      settle,
      match,
      nextMatch,
      opponentCount: currentOpponents().length,
    }),
  );
}

// The class's topmost row still at the plain attack, or its bottom row when every row is taken.
export function applyArenaExample(index: number): void {
  const example = revealExampleAt(index);
  if (!example) return;
  const parts = activeParts();
  const members = deployedMembers(guildArena());
  const memberIndex = members.findIndex(member => {
    const when = memberConditionFor(member, example.condition, { kind: 'nearestEnemy' });
    return (
      member.classKind === example.classKind &&
      memberRuleAllowed(parts, member, { when, then: example.action }, memberRank(guildArena(), member.id))
    );
  });
  if (memberIndex < 0) {
    sfx('gl.disabled', SFX_GAP['gl.disabled']);
    return;
  }
  const rules = activeRules()[memberIndex];
  if (!rules?.length) return;
  let row = rules.findIndex(item => item.when.kind === 'nearestEnemy' && item.then === 'attack');
  if (row < 0) row = rules.length - 1;
  const target = rules[row];
  const member = members[memberIndex];
  if (!target || !member) return;
  rules[row] = { when: memberConditionFor(member, example.condition, target.when), then: example.action };
  markPartUsed('condition', example.condition);
  markPartUsed('action', example.action);
  writeGuildProgress(guildArena());
  renderParty();
  closeRewardReveal();
}

// One animated floor has ended: show the cleared floor and the retreat check, then wait before the next floor.
function endDiveFloor(run: BattleRun): void {
  const dive = currentDive();
  if (!dive) return;
  const fight = fightSession();
  fight.stopTimer();
  const record = finishFloor(dive, run);
  showBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit();
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) fight.wait(wait, () => showDiveResult(dive));
  else fight.wait(wait, startDiveFloor);
}

// The instant dive: every floor in a row, with the between-floor lines shown for the last floor only.
export function finishDive(): void {
  const dive = currentDive();
  if (!dive) return;
  const fight = fightSession();
  fight.stopTimer();
  while (!dive.end) {
    let run = fight.run;
    if (!run || run.done) {
      run = startDiveBattle(dive);
      fight.showRun(run);
      renderDiveStatus();
    }
    fight.runToEnd(run);
    stageField()?.update(run);
    renderFightSeats(run);
    const record = finishFloor(dive, run);
    showBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit();
    fight.dropRun();
  }
  showDiveResult(dive);
}

// One animated floor of the guild's dive has ended: show the cleared floor and the retreat row that held, then wait.
function endGuildDiveFloor(run: BattleRun): void {
  const dive = currentGuildDive();
  if (!dive) return;
  const fight = fightSession();
  fight.stopTimer();
  const record = finishGuildDiveFloor(guildArena(), dive, run);
  writeGuildProgress(guildArena());
  showGuildBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) fight.wait(wait, () => showGuildDiveResult(dive));
  else fight.wait(wait, startGuildDiveFloor);
}

// The instant guild dive: every floor in a row, with the between-floor lines shown for the last floor only.
export function finishGuildDive(): void {
  const dive = currentGuildDive();
  if (!dive) return;
  const fight = fightSession();
  fight.stopTimer();
  while (!dive.end) {
    let run = fight.run;
    if (!run || run.done) {
      run = startGuildDiveBattle(guildArena(), dive);
      fight.showRun(run);
      renderGuildDiveStatus();
    }
    fight.runToEnd(run);
    stageField()?.update(run);
    renderFightSeats(run);
    const record = finishGuildDiveFloor(guildArena(), dive, run);
    showGuildBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
    fight.dropRun();
  }
  writeGuildProgress(guildArena());
  showGuildDiveResult(dive);
}

// The line after each guild floor: the cleared floor and HP, then the first retreat row that held, or that none did.
function showGuildBetween(record: DiveFloor): void {
  const key = record.outcome === 'win' ? 'dive.cleared' : 'dive.failed';
  const lines = [t(key, { n: record.floor, hp: pct(record.hpRatio) })];
  if (record.retreat) {
    const held = record.retreat.held;
    if (held === null) {
      lines.push(t('dive.retreatAdvanced'));
    } else {
      const rule = record.retreat.rules[held];
      lines.push(
        t('dive.retreatRowHeld', {
          row: held + 1,
          condition: rule ? formatRetreat(rule.when) : '',
        }),
      );
    }
  }
  if (record.end) lines.push(t('dive.outcome', { outcome: t(`dive.end.${record.end}`) }));
  renderGuildDiveStatus(lines);
}

// The dive's result: how it ended, the depth, the materials, the experience each member brought home and the floors.
function showGuildDiveResult(dive: GuildDive): void {
  paintGuildDiveResult(guildDiveResultModel(guildArena(), dive));
  // Every party of a single dive is home, so the batch keeps no per-party result after this frame.
  if (guildArena().dives.length === 0) {
    clearSettledDives(guildArena());
    writeGuildProgress(guildArena());
  }
}

function showBetween(record: DiveFloor): void {
  const key = record.outcome === 'win' ? 'dive.cleared' : 'dive.failed';
  const lines = [t(key, { n: record.floor, hp: pct(record.hpRatio) })];
  if (record.retreat) {
    const held = record.retreat.held;
    const rule = record.retreat.rules[held ?? 0];
    lines.push(
      t('dive.retreatCheck', {
        condition: rule ? formatRetreat(rule.when) : '',
        result: t(held === null ? 'dive.notHeld' : 'dive.held'),
      }),
    );
  }
  if (record.end) {
    const end = t(`dive.end.${record.end}`);
    lines.push(t('dive.outcome', { outcome: end }));
  }
  renderDiveStatus(lines);
}

function markRetreatHit(rowIndex: number | null = null): void {
  const rows = $('glRetreat').querySelectorAll<HTMLElement>('.rule');
  const row = rowIndex === null ? rows[0] : rows[rowIndex];
  if (!row) return;
  row.classList.add('hit');
  row.classList.add('flash');
  row.style.animationDuration = `${VIEW_TUNE.ruleFlashSec}s`;
}

function showDiveResult(dive: DiveState): void {
  const arena = guildArena();
  if (arena.homeLossFact !== null || arena.homeInheritanceFact !== null) {
    arena.homeLossFact = null;
    arena.homeInheritanceFact = null;
    writeGuildProgress(arena);
  }
  paintDiveResult(diveResultModel(diveResult(dive), dungeonId(), arena));
}

// Freeze the battle's counts into the rows. The rows keep reading the same tally after the fight ends, so the member
// cards hold the last battle's counts until the next battle starts. The build rows read the shown counts.
function publishHits(): void {
  fightSession().publishHits();
  renderHits();
}

// Light the rule row that held, or the character's name when no rule held. An enemy has no row to light.
export function flashRule(event: BattleEvent): void {
  const run = fightSession().run;
  if (!run || !run.allies.some(unit => unit.id === event.actorId)) return;
  const memberIndex = Number(event.actorId.split('-').pop());
  const area = $('glParty');
  const target = event.fallback
    ? area.querySelector<HTMLElement>(`.fallback-rule[data-member="${memberIndex}"]`)
    : event.rule === null
      ? area.querySelector<HTMLElement>(`[data-member="${memberIndex}"] .member-name`)
      : area.querySelector<HTMLElement>(`.rule[data-member="${memberIndex}"][data-slot="${event.rule}"]`);
  if (!target) return;
  fightSession().flash(target, VIEW_TUNE.ruleFlashSec);
}

function showResult(result: ReturnType<typeof battleResult>): void {
  publishHits();
  showBattleResult(battleResultModel(result, pageData().encounter));
}

// The run the playback reached the end of: the mode that owns it settles it.
export function settleRun(run: BattleRun): void {
  if (reviewingScene) {
    reviewingScene = false;
    $('glSkipToResult').hidden = true;
    reopenResultFrame();
    return;
  }
  updateSkipToResult();
  if (currentGuildDive()) endGuildDiveFloor(run);
  else if (currentDive()) endDiveFloor(run);
  else if (isArenaMode()) endArenaMatch(run);
  else showResult(battleResult(run));
}

// Replay the last battle from just before a loss reason's moment, then return to the result frame without settling.
export function reviewScene(atSec: number): void {
  const replay = sceneReplay;
  if (!replay) return;
  const run =
    replay.kind === 'arena'
      ? startArenaBattle(replay.arena, replay.index, replay.seed)
      : replay.kind === 'guildDive'
        ? startGuildDiveBattle(replay.arena, replay.dive)
        : startDiveBattle(replay.dive);
  reviewingScene = true;
  const box = !$('glResult').hidden ? $('glResult') : !$('glDiveResult').hidden ? $('glDiveResult') : null;
  if (box) closeResultFrame(box);
  $('glResultReopen').hidden = true;
  $('glSkipToResult').hidden = true;
  $('glLog').replaceChildren();
  stageField()?.clear();
  const fight = fightSession();
  fight.beginReview(run, Math.max(0, atSec - VIEW_TUNE.lossSceneLeadSec));
  if (run.done || fight.speed === 'instant') fight.finish();
  else fight.tick();
}
