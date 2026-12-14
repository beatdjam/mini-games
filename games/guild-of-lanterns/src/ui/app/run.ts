// The fight's start and settle: a battle, a trial dive or the guild's dive begins from the build screen, and every floor
// or match ends here with its reward and its result frame. The screen's reading and drawing stay in navigation.ts, so
// this file calls that one way; the playback and the dive in progress come from runtime.ts.
import { sfx } from '@engine/audio/index.ts';
import { el, pct, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { SFX_GAP } from '../../data/sfx.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import {
  deployedMembers,
  finishArenaMatch,
  memberRank,
  memberRuleAllowed,
  startArenaBattle,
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
  startGuildDiveBattle,
} from '../../logic/guildDive.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { formatRetreat } from '../screens/departure.ts';
import { showFightTab } from '../screens/fight.ts';
import { leagueMatchIndexes } from '../../data/leagues.ts';
import { showClearIfWon } from '../screens/guild.ts';
import {
  arenaResultModel,
  battleResultModel,
  closeRewardReveal,
  diveResultModel,
  guildDiveResultModel,
  hideResultFrame,
  prepareFightActions,
  revealExampleAt,
  showArenaResult as paintArenaResult,
  showBattleResult,
  showDiveResult as paintDiveResult,
  showGuildDiveResult as paintGuildDiveResult,
} from '../screens/result.ts';
import { markPartUsed } from '../screens/rules.ts';
import {
  activeParts,
  activeRules,
  currentOpponents,
  dungeonId,
  hideBox,
  isArenaMode,
  isDiveMode,
  isDungeonMode,
  memberConditionFor,
  nextLeagueMatch,
  openGuild,
  renderArena,
  renderFightSeats,
  renderHits,
  renderParty,
  sceneNow,
  selectedLeagueData,
  updateSkipToResult,
} from './navigation.ts';
import { playFloorSfx, playJingle, syncMusic } from './music.ts';
import {
  currentDive,
  currentGuildDive,
  fightSession,
  setCurrentDive,
  setCurrentGuildDive,
  stageField,
} from './runtime.ts';
import {
  arenaMatch,
  diveDungeon,
  divePickSeats,
  divePicks,
  diveRetreat,
  guildArena,
  lastArenaMatch,
  pageData,
  setArenaMatch,
  setLastArenaMatch,
  setReplaying,
} from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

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
  setCurrentDive(null);
  const fight = fightSession();
  const seed = fight.takeSeed(newSeed);
  setLastArenaMatch(arenaMatch());
  const run = startArenaBattle(guildArena(), arenaMatch(), seed);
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
  const dive = currentDive();
  if (!dive || dive.end) return;
  const fight = fightSession();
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
  const dive = createGuildDive(guildArena(), {
    dungeon: diveDungeon(),
    seed,
    members: divePicks(),
    seats: divePicks().map(id => divePickSeats()[id] ?? 1),
    retreat: diveRetreat(),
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
  const dive = currentGuildDive();
  if (!dive || dive.end) return;
  const fight = fightSession();
  const run = startGuildDiveBattle(guildArena(), dive);
  fight.begin(run);
  renderGuildDiveStatus();
  if (fight.speed === 'instant') finishGuildDive();
  else fight.tick();
}
function renderGuildDiveStatus(message?: readonly string[]): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  const dive = currentGuildDive();
  if (!dive) {
    box.hidden = true;
    return;
  }
  const lines = message ?? [
    t('dive.status', {
      dungeon: t(`dungeon.${dive.dungeon}`),
      floor: Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length),
      total: DUNGEONS[dive.dungeon].floors.length,
    }),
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
      dungeon: t(`dungeon.${dive.dungeon}`),
      floor: Math.min(dive.floorIndex + 1, dive.floors.length),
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
  paintDiveResult(diveResultModel(diveResult(dive), dungeonId()));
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
  updateSkipToResult();
  if (currentGuildDive()) endGuildDiveFloor(run);
  else if (currentDive()) endDiveFloor(run);
  else if (isArenaMode()) endArenaMatch(run);
  else showResult(battleResult(run));
}
