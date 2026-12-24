// The page's screens: which root is on, the guild's lists behind its tabs, the build screen's party and rules, and the
// walk from a card to the screen it opens. The state is in state.ts and the running handles are in runtime.ts; this file
// reads them and draws, and asks run.ts for a playback through initNavigation so the imports run one way.
import { ENEMY_GROWTH } from '../../data/growth.ts';
import { arenaEnemyLevel, enemyStats } from '../../logic/growth.ts';
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { PARTY } from '../../data/classes.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { ALLY_ELEMENTS } from '../../data/elements.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import { ENEMIES } from '../../data/enemies.ts';
import {
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
} from '../../data/gambits.ts';
import { LEAGUES, leagueMatchIndexes, type League } from '../../data/leagues.ts';
import { isStrongMatch, sceneMusic, type MusicScene } from '../../data/music.ts';
import { memberElements, seatRow, type GuildMember } from '../../data/roster.ts';
import { BATTLE_TUNE, GAMBIT_TUNE } from '../../data/tune.ts';
import type { DungeonId, Element, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../../data/types.ts';
import {
  BATTLE_DUNGEON_BACKDROPS,
  BATTLE_ENCOUNTER_BACKDROPS,
  BATTLE_LEAGUE_BACKDROPS,
  BATTLE_MATCH_BACKDROPS,
  type BattleBackdropId,
} from '../../data/view.ts';
import {
  arenaFresh,
  arenaMatchOpen,
  arenaMatchWon,
  deployedMembers,
  deployedSlots,
  detachDivePartyMember,
  diveDeparture,
  divePartyFor,
  divingMemberIds,
  dungeonOpen,
  guildParts,
  leagueOpen,
  memberActions,
  memberConditions,
  memberDef,
  memberRank,
  memberRow,
  memberSeat,
  memberSlotsFor,
  partySeats,
  seatedMembers,
  setDiveParty,
  setMemberSeat,
  syncDivePartyDraft,
  type ArenaParts,
  type GuildProgress,
} from '../../logic/arena.ts';
import type { BattleRun } from '../../logic/battle.ts';
import { clearSettledDives, withdrawGuildDive } from '../../logic/guildDive.ts';
import type { ReachMark } from '../../logic/reach.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import {
  allySeat,
  arenaMatchIntro,
  boardModel,
  buildHeading,
  buildScreenParts,
  enemyPlacements,
  enemySeat,
  memberFirstRule,
  reachActionFor,
  type BoardAllyInput,
  type BoardInput,
  type BuildHeadingInput,
  type BuildHeadingMode,
  type BuildScreenParts,
  type EnemyPlacement,
} from '../build/model.ts';
import { describeEnemy } from '../describe.ts';
import { elementChip, elementNames } from '../elementHints.ts';
import { foeSourceUrl } from '../monsters.ts';
import { elementMatchups } from '../../logic/elements.ts';
import { renderFightSeats as paintFightSeats } from '../fight/seats.ts';
import type { Speed } from '../fight/session.ts';
import { memberNameText } from '../members.ts';
import { setSoundMenuOpen } from '../parts/soundSettings.ts';
import { renderArchive } from '../screens/archive.ts';
import {
  clampDiveFloorView,
  currentDivePartyId,
  divePickSlots,
  moveDiveMemberTo,
  renderDiveBoss,
  renderDiveNote,
  renderDivePicks,
  renderDiveRecord,
  renderDiveWear,
  renderDungeonFloors,
  renderRetreat,
  resetDivePicks,
  saveCurrentDivePartyDraft,
} from '../screens/departure.ts';
import { deepestStrandedFloor, nextDivePartyDungeon, renderDiveStates, renderDungeons } from '../screens/dungeons.ts';
import { renderFacilities } from '../screens/facilities.ts';
import { renderFightScreen as paintFightScreen } from '../screens/fight.ts';
import { renderGuild, type GuildPanes } from '../screens/guild.ts';
import { renderHome } from '../screens/home.ts';
import { leagueNextMatch, renderArenaReward, renderLeagueMatches, renderLeagues } from '../screens/leagues.ts';
import { renderReception } from '../screens/reception.ts';
import { renderShop } from '../screens/shop.ts';
import { emptyDivePartyReason } from '../reasons.ts';
import { clearResultLossReason, resultLossReasonTitle, resultRebuildMemberIndex } from '../screens/result.ts';
import { hideResultFrame, resultFrameOpen } from '../result/frame.ts';
import { prepareFightActions } from '../result/actions.ts';
import { memberElementChoices, renderRoster } from '../screens/roster.ts';
import { clearWatch, renderWatch } from '../screens/watch.ts';
import {
  hideRuleHelp as clearRuleHelp,
  refreshRuleMarks as paintRuleMarks,
  renderHits as paintHits,
  renderParty as paintParty,
  type RuleTextInput,
  type RulesInput,
} from '../screens/rules.ts';
import {
  ACTION_KINDS,
  CONDITION_KINDS,
  actionAllowed,
  makeCondition,
  writePageSave,
  type PageLocation,
} from '../save.ts';
import { syncMusic, type ScreenSong } from './music.ts';
import { devToolsEnabled } from './dev.ts';
import {
  buildBoard,
  currentDive,
  currentGuildDive,
  fightSession,
  focusedGuildParty,
  guildPlayback,
  guildPlaybackInProgress,
  guildPlaybacksList,
  setCurrentDive,
  setCurrentGuildDive,
  setFocusedGuildParty,
  setGuildPlaybackSpeed,
  setWatchVisible,
  stageField,
  watchVisible,
} from './runtime.ts';
import {
  arenaMatch,
  diveDungeon,
  diveFloorView,
  divePickSeats,
  divePicks,
  diveRetreat,
  enemyHelp,
  guildArena,
  lastArenaMatch,
  pageData,
  pageMode,
  reachAction,
  reachMemberIndex,
  reachWhen,
  replaying,
  screen,
  selectedLeague,
  selectedMemberIndex,
  setArenaMatch,
  setDiveDungeon,
  setDiveFloorView,
  setDivePartyId,
  setDivePicks,
  setDiveRescueFloor,
  setEnemyHelp,
  setGuildParentTab,
  setGuildTab,
  setLeagueDetail,
  setPageMode,
  setReachAction,
  setReachMemberIndex,
  setReachWhen,
  setReplaying,
  setResetConfirming,
  setScreen,
  setSelectedLeague,
  setSelectedMemberIndex,
  type GuildTab,
} from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The playback the build screen asks for: the fight button starts a run, the instant speed ends it, and a saved dive
// resumes at its floor. boot.ts gives these once, so this file does not import run.ts.
export interface NavigationRun {
  startRun(newSeed: boolean): void;
  startGuildDiveFloor(): void;
  resumeGuildBatch(): void;
  finishDive(): void;
  finishGuildDive(): void;
  finishGuildBatch(): void;
  renderGuildDiveStatus(): void;
}

let runActions: NavigationRun | null = null;

export function initNavigation(actions: NavigationRun): void {
  runActions = actions;
}

function runPage(): NavigationRun {
  if (!runActions) throw new Error('the page has not started');
  return runActions;
}

function isGuildMode(): boolean {
  return pageMode() === 'guild';
}

function isArenaMode(): boolean {
  return pageMode() === 'league';
}

function isDiveMode(): boolean {
  return pageMode() === 'trial' && pageData().dungeon !== 'single';
}

// The guild's dive: the departure builder and the playback both keep this mode.
function isDungeonMode(): boolean {
  return pageMode() === 'dungeon';
}

// The battle is still playing on the fight screen: a run is going, or a dive is between its floors, and no result
// frame has shown yet. Leaving then asks once before the page goes back to the games list.
function battleInProgress(): boolean {
  if (screen() !== 'fight') return false;
  const parties = guildPlaybacksList();
  if (parties.length > 0) return parties.some(party => !party.dive.end) || guildPlaybackInProgress();
  const dive = currentDive();
  if (dive) return !dive.end;
  return fightSession().inProgress();
}

function dungeonId(): DungeonId {
  if (isDungeonMode()) return diveDungeon();
  const location = pageData().dungeon;
  return location === 'single' || location === 'arena' ? 'forest' : location;
}

function selectedLeagueData(): League {
  return LEAGUES.find(league => league.id === selectedLeague()) ?? LEAGUES[0]!;
}

// The open match of the chosen league, or null when every match in it is won.
function nextLeagueMatch(): number | null {
  return leagueNextMatch(guildArena(), selectedLeagueData());
}

// The screen's song: the guild, the build screen and the dungeon's departure have their own, and a fight takes its
// battlefield's colour. A strong fight is the fight's own strong arrangement, not the engine's boss arrangement.
function sceneNow(): ScreenSong {
  let scene: MusicScene = 'guild';
  if (!isGuildMode()) {
    if (isDungeonMode() || isDiveMode()) scene = screen() === 'build' ? 'dungeon' : 'fight';
    else if (screen() === 'build') scene = 'build';
    else scene = isArenaMode() && isStrongMatch(arenaMatch()) ? 'strong' : 'fight';
  }
  return { name: sceneMusic(scene, battleBackdrop()), boss: false };
}

function changed(): void {
  if (isArenaMode() || isDungeonMode()) writeGuildProgress(guildArena());
  else writePageSave(pageData());
  resetBattle();
  refreshRuleMarks();
  renderReach();
}

export function resetBattle(): void {
  fightSession().clear(true);
  setCurrentDive(null);
  setCurrentGuildDive(null);
  setReplaying(false);
  const stage = stageField();
  if (stage) stage.clear();
  else $('glStage').replaceChildren();
  $('glLog').replaceChildren();
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  hideBox($('glBuildBatchResult'));
  clearWatch();
  $('glBattle').classList.remove('watching');
  $('glWatch').hidden = true;
}

// A box the page keeps beside the result frame: the batch results have no music or buttons to put back.
export function hideBox(box: HTMLElement): void {
  box.hidden = true;
  box.replaceChildren();
}

function openGuild(): void {
  clearResultLossReason();
  setPageMode('guild');
  setScreen('build');
  setResetConfirming(false);
  setDiveDungeon('forest');
  setDiveRescueFloor(null);
  setDivePartyId(null);
  resetBattle();
  renderLocation();
}

// The home screen: the guild with its first top tab open.
function openGuildHome(): void {
  setGuildParentTab('home');
  openGuild();
}

// One small tab of the guild: a result's way in opens the guild on that tab's own top tab.
function openGuildTab(tab: GuildTab): void {
  setGuildTab(tab);
  openGuild();
}

// The one build screen: a league match, a dungeon departure and the trial open it the same way. Only the top row and
// the main button tell them apart.
function openBuildScreen(): void {
  clearResultLossReason();
  setScreen('build');
  setSelectedMemberIndex(0);
  setReachMemberIndex(0);
  setReachAction('attack');
  resetBattle();
  renderLocation();
}

// A dungeon card or its rescue button opens the departure builder. The party is the one the dungeon remembers, or the
// guild's deployed one for a dungeon it has not sent a party to; a rescue names the floor the caller gives, or the
// deepest floor the stranded wait on.
function openDungeonDeparture(id: DungeonId, rescue: boolean, floor?: number): void {
  const arena = guildArena();
  if (!dungeonOpen(arena, id)) return;
  const saved = divePartyFor(arena, id);
  setDiveDungeon(id);
  setDiveRescueFloor(rescue ? (floor ?? deepestStrandedFloor(arena, id)) : null);
  setDivePartyId(null);
  setDiveFloorView(0);
  resetDivePicks();
  // A dungeon with no members yet takes the departure's chosen members, and they leave any party that held them as
  // a press on their chip does.
  if ((!saved || saved.members.length === 0) && divePicks().length > 0) {
    let detached = false;
    for (const memberId of divePicks()) {
      if (detachDivePartyMember(arena, memberId, saved?.id ?? null) >= 0) detached = true;
    }
    if (saved) {
      syncDivePartyDraft(arena, saved.id, {
        destination: id,
        picks: divePicks(),
        seats: divePickSeats(),
        retreat: diveRetreat(),
      });
    }
    if (detached || saved) writeGuildProgress(arena);
  }
  setPageMode('dungeon');
  openBuildScreen();
  renderRetreat(changed);
}

// A party card's own press opens the departure builder on that remembered party, so its members, seats and retreat
// rows are the ones the card shows.
function openDiveParty(partyId: string): void {
  const party = guildArena().diveParties.find(item => item.id === partyId);
  if (!party) return;
  setDiveDungeon(party.destination as DungeonId);
  setDivePartyId(party.id);
  setDiveRescueFloor(null);
  setDiveFloorView(0);
  resetDivePicks();
  setPageMode('dungeon');
  openBuildScreen();
  renderRetreat(changed);
}

// Add a party up to the war room's count: it starts on an open dungeon no party has gone to yet, with the arena's own
// party as its first draft, and opens that party's departure builder.
function addDiveParty(): void {
  const arena = guildArena();
  const dungeon = nextDivePartyDungeon(arena);
  const choice = diveDeparture(arena, dungeon);
  for (const memberId of choice.picks) detachDivePartyMember(arena, memberId, null);
  const party = setDiveParty(arena, {
    destination: dungeon,
    members: choice.picks,
    seats: choice.seats,
    retreat: choice.retreat,
  });
  if (!party) return;
  writeGuildProgress(arena);
  openDiveParty(party.id);
}

// Keep the party the departure builder shows and go back to the dungeon's tab. The edits are already kept as they
// happen; this press saves the draft once more before leaving the screen.
function rememberDivePartyAndReturn(): void {
  saveCurrentDivePartyDraft();
  openGuildTab('dungeons');
}

// A dive the guild kept goes back to the fight screen at the floor it stopped on. Two or more dives still out go
// back to the watch screen, with every party running from its own floor.
function resumeGuildDive(index: number): void {
  const arena = guildArena();
  const active = arena.dives.filter(dive => !dive.end);
  if (active.length === 0) return;
  if (active.length > 1) {
    runPage().resumeGuildBatch();
    return;
  }
  const selected = arena.dives[index];
  const dive = selected && !selected.end ? selected : active[0]!;
  setDiveDungeon(dive.dungeon);
  setDiveRescueFloor(null);
  setPageMode('dungeon');
  setScreen('fight');
  resetBattle();
  setCurrentGuildDive(dive);
  fightSession().restoreSeed(dive.seed);
  $('glSeed').textContent = String(dive.seed);
  renderLocation();
  runPage().startGuildDiveFloor();
}

// The guild calls one dive home from the dungeon tab: the floors it cleared pay as a retreat, its floor in progress
// stays uncleared, and the guild redraws on the tab it is showing.
function returnGuildDive(index: number): void {
  const arena = guildArena();
  const dive = arena.dives[index];
  if (!dive || !withdrawGuildDive(arena, dive)) return;
  if (arena.dives.length === 0) clearSettledDives(arena);
  writeGuildProgress(arena);
  renderLocation();
}

// A league card opens its matches in the guild; the build screen waits behind a match.
function showLeagueMatches(leagueId: string): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(guildArena().cleared, league, guildArena().bosses)) return;
  setSelectedLeague(league.id);
  setLeagueDetail(league.id);
  setResetConfirming(false);
  setPageMode('guild');
  setScreen('build');
  resetBattle();
  renderLocation();
}

function openLeagueMatch(leagueId: string, index: number): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (
    !league ||
    !leagueOpen(guildArena().cleared, league, guildArena().bosses) ||
    !arenaMatchOpen(guildArena().cleared, index)
  )
    return;
  setSelectedLeague(league.id);
  setLeagueDetail(league.id);
  setArenaMatch(index);
  setDivePartyId(null);
  setDiveRescueFloor(null);
  setPageMode('league');
  resetDivePicks();
  openBuildScreen();
}

function startTrial(location: PageLocation): void {
  setPageMode('trial');
  pageData().dungeon = location;
  $<HTMLSelectElement>('glDungeon').value = location;
  writePageSave(pageData());
  openBuildScreen();
  renderRetreat(changed);
}

// The fight button moves to the fight screen and starts the battle there. Going back to the build screen keeps the
// chosen match and rules. A match with no member who can go out does not start.
function enterFight(): void {
  if ((isArenaMode() || isDungeonMode()) && activeParty().length === 0) return;
  setScreen('fight');
  renderLocation();
  runPage().startRun(true);
}

function openBuild(): void {
  if (isGuildMode()) return;
  const focusMember = resultRebuildMemberIndex();
  setScreen('build');
  if (focusMember !== null) {
    const count = activeParty().length;
    if (count > 0) {
      setSelectedMemberIndex(Math.max(0, Math.min(count - 1, focusMember)));
      setReachMemberIndex(selectedMemberIndex());
      const first = memberFirstRule(activeRules(), selectedMemberIndex());
      setReachAction(first.action);
      setReachWhen(first.when);
      hideRuleHelp();
      $('glBuild').classList.add('sheet-open');
    }
  }
  resetBattle();
  renderLocation();
}

// "Again" replays the match just fought; a win has already moved the arena on, so it steps back first.
function replayRun(): void {
  const last = lastArenaMatch();
  if (isArenaMode() && last !== null) setArenaMatch(last);
  runPage().startRun(false);
}

// "Next match" opens the build screen on the open match of the chosen league.
function openNextArenaMatch(): void {
  const next = nextLeagueMatch();
  if (next === null) {
    openGuild();
    return;
  }
  setArenaMatch(next);
  openBuild();
}

function selectMember(index: number): void {
  const count = activeParty().length;
  setSelectedMemberIndex(count === 0 ? 0 : Math.max(0, Math.min(count - 1, index)));
  setReachMemberIndex(selectedMemberIndex());
  // The arrow follows the picked member's first rule, the row the rule column highlights, not a fixed default.
  const first = memberFirstRule(activeRules(), selectedMemberIndex());
  setReachAction(first.action);
  setReachWhen(first.when);
  hideRuleHelp();
  renderParty();
  renderReach();
}

// An enemy token takes over the rules column: the name, attribute and count, then one line each for its traits, its own
// move and the attributes that beat it. A target a melee cannot reach while it flies says why.
function showEnemyHelp(
  kind: EnemyKind,
  seat: number,
  count: number,
  name = t(`enemy.${kind}`),
  reach: ReachMark | null = null,
): void {
  setEnemyHelp({ seat, kind, count });
  hideRuleHelp();
  $('glParty').hidden = true;
  $('glMemberHead').hidden = true;
  const box = $('glEnemyHelp');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'enemy-help-head';
  const nameNode = document.createElement('span');
  nameNode.className = 'enemy-help-name';
  nameNode.textContent = name;
  head.append(nameNode);
  const def = ENEMIES[kind];
  if (def.element) {
    head.append(enemyHelpSeparator(), elementChip(def.element, 'enemy-help-element'));
  }
  head.append(enemyHelpSeparator());
  const amount = document.createElement('span');
  amount.className = 'enemy-help-count';
  amount.textContent = t('board.count', { n: count });
  head.append(amount);
  box.append(head);
  if (reach === 'air') {
    const reason = document.createElement('div');
    reason.className = 'enemy-help-line enemy-help-reason';
    reason.textContent = t('builder.reach.airReason');
    box.append(reason);
  }
  for (const line of describeEnemy(kind)) {
    const node = document.createElement('div');
    node.className = 'enemy-help-line';
    node.textContent = line;
    box.append(node);
  }
  box.hidden = false;
  renderBoard();
}

function enemyHelpSeparator(): HTMLElement {
  const node = document.createElement('span');
  node.className = 'enemy-help-sep';
  node.textContent = t('list.sep');
  return node;
}

function hideEnemyHelp(): void {
  setEnemyHelp(null);
  $('glParty').hidden = false;
  const box = $('glEnemyHelp');
  box.hidden = true;
  box.replaceChildren();
}

function activeParts(): ArenaParts {
  return guildParts(guildArena());
}

// The members of the guild's dive: the party before it starts, and the dive's own party while it runs. A dive takes
// its members off the arena's deployed list, so the builder and the fight read the dive's list instead.
function dungeonMembers(): GuildMember[] {
  const dive = currentGuildDive();
  if (dive) {
    return dive.members
      .map(member => memberDef(guildArena(), member.id))
      .filter((member): member is GuildMember => member !== undefined);
  }
  return divePicks()
    .map(id => memberDef(guildArena(), id))
    .filter((member): member is GuildMember => member !== undefined);
}

function dungeonSlots(): PartySlot[] {
  const dive = currentGuildDive();
  if (dive) {
    return dive.members.map(member => ({
      classKind: memberDef(guildArena(), member.id)!.classKind,
      row: seatRow(member.seat),
      seat: member.seat,
    }));
  }
  return divePickSlots();
}

function activeMember(index: number): GuildMember | null {
  if (isArenaMode()) return deployedMembers(guildArena())[index] ?? null;
  if (isDungeonMode()) return dungeonMembers()[index] ?? null;
  return null;
}

function activeParty(): readonly PartySlot[] {
  if (isArenaMode()) return deployedSlots(guildArena());
  if (isDungeonMode()) return dungeonSlots();
  return PARTY;
}

function memberSlotCount(index: number): number {
  const member = activeMember(index);
  return member ? memberSlotsFor(activeParts(), member, memberRank(guildArena(), member.id)) : GAMBIT_TUNE.slots;
}

function activeRules(): GambitRule[][] {
  if (isArenaMode()) return deployedMembers(guildArena()).map(member => guildArena().rules[member.id] ?? []);
  if (isDungeonMode()) return dungeonMembers().map(member => guildArena().rules[member.id] ?? []);
  return pageData().rules;
}

// The fixed last row's action: the guild keeps it by member id, the trial and its dive by party slot.
function activeFallback(index: number): ActionKind {
  const member = activeMember(index);
  if (member) return guildArena().fallbacks[member.id] ?? 'attack';
  return pageData().fallbacks[index] ?? 'attack';
}

function setActiveFallback(index: number, action: ActionKind): void {
  const member = activeMember(index);
  if (member) guildArena().fallbacks[member.id] = action;
  else if (index < pageData().fallbacks.length) pageData().fallbacks[index] = action;
  changed();
}

function conditionKinds(memberIndex: number): readonly ConditionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberConditions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  const actions = availableActions(memberIndex);
  return CONDITION_KINDS.filter(kind => actions.some(action => pairAllowed(kind, action)));
}

function availableActions(memberIndex: number): readonly ActionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberActions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  return ACTION_KINDS.filter(action => actionAllowed(classKind, action));
}

// The attributes a condition may name: a mage reads its own table, another class or the trial's fixed party every one.
function elementChoices(memberIndex: number): readonly Element[] {
  const member = activeMember(memberIndex);
  if (!member || member.classKind !== 'mage') return ALLY_ELEMENTS;
  const elements = memberElements(member);
  return elements.length ? elements : ALLY_ELEMENTS;
}

// A condition bound to a member: an attribute the member cannot cast falls back to one it can.
function memberConditionFor(member: GuildMember, kind: ConditionKind, previous: GambitCondition): GambitCondition {
  const condition = makeCondition(kind, previous);
  if (condition.kind !== 'enemyWeakTo') return condition;
  const choices = memberElementChoices(member);
  const allowed = choices.length ? choices : ALLY_ELEMENTS;
  return allowed.includes(condition.element) ? condition : { kind: 'enemyWeakTo', element: allowed[0] ?? 'fire' };
}

// The guild is the first screen. A league or the trial opens the build screen; the fight button opens the fight
// screen. Both keep the guild's three lists behind the top tabs.
function renderLocation(): void {
  setSoundMenuOpen(false);
  const guild = isGuildMode();
  $('glApp').classList.toggle('gl-build', !guild && screen() === 'build');
  $('glApp').classList.toggle('gl-fight', !guild && screen() === 'fight');
  $('glGuild').hidden = !guild;
  $('glLayout').hidden = guild;
  $('glGuildPurse').hidden = !guild;
  $('glGuildTabs').hidden = !guild;
  $('glTopContext').hidden = guild;
  $('glBackToGuild').hidden = guild;
  $('glTopBuildActions').hidden = guild || screen() !== 'build';
  $('glTopFightActions').hidden = guild || screen() !== 'fight';
  $('glFightSpeed').hidden = guild || screen() !== 'fight';
  const showTestRun = !guild && screen() === 'build' && buildScreenParts(buildInput()).testRun;
  $('glTestRun').hidden = !showTestRun;
  $('glFight').hidden = guild || screen() !== 'build';
  $('glFightReason').hidden = guild || screen() !== 'build';
  $('glBuildActions').hidden = guild || screen() !== 'build';
  $('glTopMenuButton').hidden = guild;
  $('glApp').classList.remove('top-menu-open');
  $<HTMLButtonElement>('glTopMenuButton').setAttribute('aria-expanded', 'false');
  $('glBuildTitle').hidden = guild || screen() !== 'build';
  $('glFightLeague').hidden = guild || screen() !== 'fight';
  $('glFightTitle').hidden = guild || screen() !== 'fight';
  syncMusic(sceneNow());
  if (guild) {
    renderGuild(guildPanes);
    return;
  }
  $('glBuild').hidden = screen() !== 'build';
  $('glBattle').hidden = screen() !== 'fight';
  if (screen() === 'build') renderBuildScreen();
  else if (watchVisible()) renderWatchScreen();
  else {
    renderFightScreen();
    updateSkipToResult();
  }
}

// The watch screen: every party's small battle in the fight frame. The top band keeps the one speed and the way back to
// the guild; the cards open one party's own fight screen.
function renderWatchScreen(): void {
  const entries = guildPlaybacksList();
  $('glBattle').classList.add('watching');
  $('glWatch').hidden = false;
  $('glFightLeague').textContent = t('battle.diveTitle');
  $('glFightTitle').textContent = t('watch.title', { n: entries.length });
  $('glBackToGuild').textContent = t('guild.back');
  $('glFightInfoButton').hidden = true;
  $('glBatch').hidden = true;
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  prepareFightActions(false);
  renderWatch(guildArena(), entries);
}

// One party's card was pressed: its own fight screen opens on the run it has now, with the lines it has logged so far.
function focusWatchParty(partyId: string): void {
  if (resultFrameOpen()) return;
  const entry = guildPlayback(partyId);
  if (!entry) return;
  setDiveDungeon(entry.dive.dungeon);
  setFocusedGuildParty(partyId);
  setWatchVisible(false);
  renderLocation();
  runPage().renderGuildDiveStatus();
  const run = entry.session.run ?? entry.session.lastRun;
  if (run) {
    stageField()?.render(run);
    renderFightSeats(run);
  }
  const log = $('glLog');
  log.replaceChildren();
  for (const line of entry.log) log.append(line);
  log.scrollTop = log.scrollHeight;
  $('glBackToGuild').textContent = t('watch.back');
}

// Back from one party's fight screen to the watch screen. The stage is the party's own; the watch screen draws each
// party's small one again.
function showWatchFromFocus(): void {
  setFocusedGuildParty(null);
  setWatchVisible(true);
  stageField()?.clear();
  $('glLog').replaceChildren();
  renderLocation();
}

// The top band's way back: from one party's fight screen to the watch screen, and from the watch screen to the guild.
function leaveFight(): void {
  if (resultFrameOpen()) {
    openGuild();
    return;
  }
  if (guildPlaybacksList().length > 1 && focusedGuildParty() !== null) {
    showWatchFromFocus();
    return;
  }
  openGuild();
}

function buildMode(): BuildHeadingMode {
  return isArenaMode() ? 'league' : isDungeonMode() ? 'dungeon' : isDiveMode() ? 'dive' : 'trial';
}

// What the one build screen reads: the way in, the league match, the dungeon and the encounter. The top row, the main
// button and the top band all come from it, so the way in changes nothing else on the screen.
function buildInput(): BuildHeadingInput {
  return {
    mode: buildMode(),
    league: isArenaMode() ? selectedLeagueData() : null,
    matchIndex: arenaMatch(),
    dungeonId: dungeonId(),
    encounter: pageData().encounter,
  };
}

function renderBuildScreen(): void {
  const parts = buildScreenParts(buildInput());
  const cannotStart = (isArenaMode() || isDungeonMode()) && activeParty().length === 0;
  $<HTMLButtonElement>('glFight').disabled = cannotStart;
  $<HTMLButtonElement>('glTestRun').disabled = cannotStart;
  $<HTMLButtonElement>('glBatch').disabled = cannotStart;
  const startReason = cannotStart
    ? isArenaMode()
      ? t('reason.noFightMembers')
      : (emptyDivePartyReason(guildArena(), currentDivePartyId(guildArena())) ?? t('reason.partyEmpty'))
    : '';
  const reason = $('glFightReason');
  reason.textContent = startReason;
  reason.hidden = startReason === '';
  clampSelection();
  $('glBuildTop').hidden = false;
  $('glBuildPurpose').textContent = parts.heading;
  $('glEncounterRow').hidden = parts.selects !== 'all';
  $('glRetreat').hidden = !parts.retreat;
  $('glRetreatSection').hidden = !parts.retreat;
  $('glLevelRow').hidden = parts.selects === 'none';
  $('glPresetRow').hidden = parts.selects === 'none';
  $('glArena').hidden = !parts.arena;
  $('glRememberParty').hidden = !parts.picks;
  $('glTestRun').hidden = !parts.testRun;
  $('glDungeonRow').hidden = parts.selects === 'none';
  $('glDungeonFloors').hidden = !parts.floors;
  if (parts.arena) renderArena();
  renderFirstSection(parts);
  renderFoeSummary();
  renderDiveNote();
  if (!parts.arena) {
    $('glBuildBatchResult').hidden = true;
    $('glBuildBatchResult').replaceChildren();
  }
  clampDiveFloorView();
  if (!parts.arena && parts.floors) renderDungeonFloors(currentGuildDive() !== null);
  renderDiveBoss();
  renderDiveRecord();
  renderDiveWear();
  renderDivePicks(currentGuildDive() !== null);
  renderArenaSeatLimit(parts.arena);
  renderBuildTitle();
  labelControls();
  renderBuildLossReason();
  renderParty();
  renderReach();
}

// The first group's heading and one-line description: the arena's opponents or the dungeon's destination.
function renderFirstSection(parts: BuildScreenParts): void {
  const dungeon = parts.floors;
  $('glFirstTitle').textContent = t(dungeon ? 'builder.destinationTitle' : 'builder.foeTitle');
  $('glFirstDesc').textContent = t(dungeon ? 'builder.destinationDesc' : 'builder.foeDesc');
  const intro = parts.arena ? arenaMatchIntro(arenaMatch()) : null;
  const box = $('glMatchIntro');
  if (!intro) {
    box.hidden = true;
    $('glMatchLine').textContent = '';
    $('glMatchTrait').textContent = '';
    return;
  }
  $('glMatchLine').textContent = intro.line;
  $('glMatchTrait').textContent = intro.trait;
  box.hidden = false;
}

// One foe card in the top group: its face, name, HP, element and one-line traits.
function foeCard(placement: EnemyPlacement): HTMLElement {
  const def = ENEMIES[placement.kind];
  const card = document.createElement('article');
  card.className = 'arena-enemy foe-card';
  card.dataset.enemyKind = placement.kind;
  const face = document.createElement('img');
  face.className = 'foe-face';
  face.src = foeSourceUrl(placement.kind);
  face.alt = '';
  face.draggable = false;
  face.setAttribute('aria-hidden', 'true');
  const body = document.createElement('div');
  body.className = 'foe-body';
  const head = document.createElement('div');
  head.className = 'foe-head';
  const name = document.createElement('span');
  name.className = 'arena-enemy-name foe-name';
  name.textContent = placement.name;
  head.append(name);
  if (placement.count > 1) {
    const count = document.createElement('span');
    count.className = 'arena-enemy-count foe-count';
    count.textContent = t('board.count', { n: placement.count });
    head.append(count);
  }
  if (def.element) head.append(elementChip(def.element, 'foe-element'));
  const hp = document.createElement('span');
  hp.className = 'foe-hp';
  hp.textContent = `${t('battle.hpLabel')} ${enemyStats(def, currentEnemyLevel()).hp}`;
  head.append(hp);
  body.append(head);
  const feature = document.createElement('p');
  feature.className = 'foe-feature';
  feature.textContent = foeFeatureText(placement.kind);
  body.append(feature);
  card.append(face, body);
  return card;
}

function foeFeatureText(kind: EnemyKind): string {
  const def = ENEMIES[kind];
  const traits = def.traits.map(trait => t(`trait.${trait}`)).join(t('list.sep'));
  const core =
    traits ||
    (kind === 'brute' || kind === 'storm' || kind === 'forestLord'
      ? t(`builder.foeMove.${kind}`)
      : t('enemy.noTraits'));
  if (!def.element) return core;
  const strong = elementMatchups(def.element).strong;
  if (!strong.length) return core;
  return `${core} ${t('enemy.weakTo', { elements: elementNames(strong) })}`;
}

// The opponents in the first group: the arena's match, the trial's encounter or the selected dungeon floor.
function renderFoeSummary(): void {
  const foes = currentOpponents();
  const showArena = (isArenaMode() || pageMode() === 'trial') && foes.length > 0;
  const showDive = isDungeonMode() && foes.length > 0;
  renderFoeList($('glArenaEnemies'), showArena ? foes : [], showArena);
  renderFoeList($('glDiveFoes'), showDive ? foes : [], showDive);
}

function renderFoeList(box: HTMLElement, opponents: readonly EnemySpawn[], show: boolean): void {
  box.replaceChildren();
  box.hidden = !show;
  if (!show) return;
  for (const placement of enemyPlacements(opponents)) box.append(foeCard(placement));
}

// The first loss reason stays as one line on the build screen opened by "fix the plan".
function renderBuildLossReason(): void {
  const line = $('glBuildLossReason');
  const title = resultLossReasonTitle();
  line.hidden = title === null;
  line.textContent = title === null ? '' : t('result.lossReasonKeep', { reason: title });
}

// The arena build's one line under the board: how many members the match can field.
function renderArenaSeatLimit(show: boolean): void {
  const line = $('glArenaSeats');
  line.hidden = !show;
  line.textContent = show ? t('builder.seatLimit', { n: partySeats(guildArena().cleared) }) : '';
}

function renderFightScreen(): void {
  $('glBattle').classList.remove('watching');
  $('glWatch').hidden = true;
  $('glFightInfoButton').hidden = false;
  paintFightScreen({
    arena: isArenaMode(),
    dungeon: isDungeonMode(),
    heading: fightHeadingParts(),
    labelControls,
    prepareActions: prepareFightActions,
    renderSeats: () => renderFightSeats(),
  });
}

function renderBuildTitle(): void {
  $('glBuildTitle').textContent = buildHeading(buildInput());
}

function fightHeadingParts(): { line: string; title: string } {
  if (isArenaMode()) {
    const league = selectedLeagueData();
    const indexes = leagueMatchIndexes(league);
    const match = ARENA_MATCHES[arenaMatch()];
    const position = Math.max(1, indexes.indexOf(arenaMatch()) + 1);
    return {
      line: t('arena.matchLine', { league: t(`league.${league.id}`), n: position }),
      title: match ? t(`arena.match.${match.id}`) : '',
    };
  }
  if (isDungeonMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  if (isDiveMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  return { line: t('battle.trialTitle'), title: t(`encounter.${pageData().encounter}`) };
}

// A match picks its own battlefield; a match with no entry uses the league's default. The trial borrows the nearest
// encounter's field, and a dive walks its dungeon's own field.
function battleBackdrop(): BattleBackdropId {
  if (isArenaMode()) {
    const match = ARENA_MATCHES[arenaMatch()];
    const own = match ? BATTLE_MATCH_BACKDROPS[match.id] : undefined;
    return own ?? BATTLE_LEAGUE_BACKDROPS[selectedLeagueData().id] ?? 'yard';
  }
  if (isDungeonMode() || isDiveMode()) return BATTLE_DUNGEON_BACKDROPS[dungeonId()] ?? 'forest';
  return BATTLE_ENCOUNTER_BACKDROPS[pageData().encounter] ?? 'yard';
}

function clampSelection(): void {
  const count = activeParty().length;
  if (count === 0) {
    setSelectedMemberIndex(0);
    return;
  }
  if (selectedMemberIndex() >= count) setSelectedMemberIndex(count - 1);
  if (reachMemberIndex() >= count) setReachMemberIndex(selectedMemberIndex());
}

function labelControls(): void {
  const parts = buildScreenParts(buildInput());
  $('glBackToGuild').textContent = parts.back;
  $('glRememberParty').textContent = t('guild.divePartyRemember');
  $('glFight').textContent = parts.primary;
  $('glBatch').textContent = t(isDiveMode() ? 'battle.diveBatch' : 'battle.batch');
  $('glTestRun').textContent = t('arena.testRun');
}

function renderArena(): void {
  const league = selectedLeagueData();
  const indexes = leagueMatchIndexes(league);
  if (!indexes.includes(arenaMatch()) || !arenaMatchOpen(guildArena().cleared, arenaMatch())) {
    setArenaMatch(indexes.find(index => index <= guildArena().cleared) ?? indexes[0] ?? 0);
  }
  renderArenaReward();
  $('glArena').hidden = $('glArenaReward').hidden;
}

function renderReach(): void {
  if (isGuildMode() || screen() !== 'build') return;
  setReachAction(reachActionFor(reachAction()));
  renderBoard();
}

// The board reads the same state as the rule column: the seats, the opponents and what the picked action reaches.
function renderBoard(): void {
  const board = buildBoard();
  if (!board || isGuildMode() || screen() !== 'build') return;
  const model = boardModel(boardInput());
  const help = enemyHelp();
  if (
    help &&
    !model.enemies.some(token => token.kind === help.kind && enemySeat(token.row, token.slot) === help.seat)
  ) {
    hideEnemyHelp();
    model.selectedEnemySeat = null;
  }
  board.render(model);
}

// The state the model takes: the party as the screen shows it, the opponents, and the member and rule the marks follow.
// The arena's board keeps a seated member who cannot go out in its seat with a mark; the move and the pick follow the
// members who can fight.
function boardInput(): BoardInput {
  const dungeon = isDungeonMode();
  const diveSeats: Record<string, Seat> = dungeon ? { ...divePickSeats() } : {};
  if (dungeon) {
    for (const member of currentGuildDive()?.members ?? []) diveSeats[member.id] = member.seat;
  }
  if (isArenaMode()) {
    return {
      allies: arenaBoardAllies(),
      opponents: currentOpponents(),
      reachMemberIndex: reachMemberIndex(),
      reachAction: reachAction(),
      reachWhen: reachWhen(),
      selectedEnemySeat: enemyHelp()?.seat ?? null,
    };
  }
  return {
    allies: activeParty().map((slot, index) => {
      const member = activeMember(index);
      return {
        slot,
        member,
        seat: allySeat(slot, index, { arena: guildArena(), dungeon, diveSeats }),
        reachRow: member ? memberRow(guildArena(), member.id) : slot.row,
        name: memberName(index),
        elements: member ? memberElementChoices(member) : [],
        battleIndex: index,
        unavailable: null,
      };
    }),
    opponents: currentOpponents(),
    reachMemberIndex: reachMemberIndex(),
    reachAction: reachAction(),
    reachWhen: reachWhen(),
    selectedEnemySeat: enemyHelp()?.seat ?? null,
  };
}

// The arena's seats as the board shows them: every seated member in its seat, with the ones who cannot fight marked.
function arenaBoardAllies(): BoardAllyInput[] {
  const arena = guildArena();
  const battleIndexes = new Map(deployedMembers(arena).map((member, index) => [member.id, index]));
  return seatedMembers(arena).map(member => {
    const seat = memberSeat(arena, member.id);
    return {
      slot: { classKind: member.classKind, row: seatRow(seat), seat },
      member,
      seat,
      reachRow: seatRow(seat),
      name: memberNameText(member),
      elements: memberElementChoices(member),
      battleIndex: battleIndexes.get(member.id) ?? null,
      unavailable: memberUnavailableMark(arena, member.id),
    };
  });
}

// The mark a seated member carries when it cannot go out: downed, stranded or away on a dive.
function memberUnavailableMark(arena: GuildProgress, id: string): string | null {
  if (arena.downed.includes(id)) return t('guild.downed');
  if (arena.stranded[id]) return t('guild.strandedShort');
  if (divingMemberIds(arena).includes(id)) return t('guild.diving');
  return null;
}

// The guild frame in screens/guild.ts asks for only the open tab's lists; these are the painters it calls.
const guildPanes: GuildPanes = {
  home: renderHome,
  leagues: renderLeagues,
  matches: renderLeagueMatches,
  roster: () => renderRoster({ opponentCount: currentOpponents().length }),
  archive: () => renderArchive({ opponentCount: currentOpponents().length }),
  dungeons: renderDungeons,
  dives: renderDiveStates,
  reception: () => renderReception({ opponentCount: currentOpponents().length }),
  facilities: () => renderFacilities({ opponentCount: currentOpponents().length }),
  shop: renderShop,
};

function memberName(index: number): string {
  const member = activeMember(index);
  if (member) return memberNameText(member);
  const slot = activeParty()[index];
  return slot ? t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(index) }) : '';
}

// The row a member stands in on the screen it is being built for. A dive member reads the dive's seat.
function activeMemberRow(member: GuildMember): Row {
  if (!isDungeonMode()) return memberRow(guildArena(), member.id);
  const dive = currentGuildDive();
  const seat = dive?.members.find(entry => entry.id === member.id)?.seat ?? divePickSeats()[member.id];
  return seat === undefined ? member.row : seatRow(seat);
}

// Move the chosen member to a seat: an empty seat takes it, an occupied seat swaps the two. The selection follows the
// member to its new place.
function moveFormationTo(seat: number): void {
  if (isDungeonMode()) {
    if (currentGuildDive()) return;
    const member = activeMember(selectedMemberIndex());
    if (!member) return;
    moveDiveMemberTo(member.id, seat as Seat, () => {
      renderParty();
      renderReach();
    });
    return;
  }
  if (!isArenaMode()) return;
  const member = activeMember(selectedMemberIndex());
  if (!member) return;
  if (!setMemberSeat(guildArena(), member.id, seat as Seat)) return;
  writeGuildProgress(guildArena());
  setDivePicks(seatedMembers(guildArena()).map(item => item.id));
  const at = deployedMembers(guildArena()).findIndex(item => item.id === member.id);
  if (at >= 0) {
    setSelectedMemberIndex(at);
    setReachMemberIndex(at);
  }
  renderParty();
  renderReach();
}

// The rule column and the board share the page's state; the screen reads it through this input.
function rulesInput(): RulesInput {
  return {
    party: activeParty(),
    selected: selectedMemberIndex(),
    memberAt: activeMember,
    rulesAt: index => activeRules()[index] ?? [],
    slotCount: memberSlotCount,
    conditionKindsAt: conditionKinds,
    elementsAt: elementChoices,
    actionsAt: availableActions,
    fallbackAt: activeFallback,
    memberRowOf: activeMemberRow,
    memberNameAt: memberName,
    text: ruleTextInput(),
    hits: fightSession().shownHits,
    repaint: renderParty,
    refresh: () => {
      renderParty();
      renderReach();
    },
    onChanged: changed,
    onFallback: setActiveFallback,
    onReach: renderReach,
  };
}

function ruleTextInput(): RuleTextInput {
  return {
    opponents: currentOpponents(),
    conditionFresh: kind => isArenaMode() && arenaFresh(guildArena().fresh, 'condition', kind),
    actionFresh: action => isArenaMode() && arenaFresh(guildArena().fresh, 'action', action),
  };
}

// The enemy help takes the rule column's place; drawing the rows always brings them back.
function renderParty(): void {
  hideEnemyHelp();
  clampSelection();
  paintParty(rulesInput());
}

function renderHits(): void {
  paintHits(rulesInput());
}

function refreshRuleMarks(): void {
  paintRuleMarks(rulesInput());
}

function hideRuleHelp(): void {
  clearRuleHelp();
}

function memberNumber(index: number): number {
  const party = activeParty();
  let number = 0;
  for (let i = 0; i <= index; i++) if (party[i]?.classKind === party[index]?.classKind) number++;
  return number;
}

// The attributes of the opponents the builder shows: the arena's chosen match, the departure's chosen floor, or the
// one encounter.
function currentOpponents(): readonly EnemySpawn[] {
  if (isArenaMode()) return ARENA_MATCHES[arenaMatch()]?.enemies ?? [];
  if (isDungeonMode()) {
    const floors = DUNGEONS[dungeonId()].floors;
    const encounter = floors[Math.max(0, Math.min(floors.length - 1, diveFloorView()))];
    return encounter ? ENCOUNTERS[encounter].enemies : [];
  }
  if (isDiveMode()) return [];
  return ENCOUNTERS[pageData().encounter].enemies;
}

// The level those opponents fight at, as the battle makes them: the match's, the viewed floor's, or the table's own.
function currentEnemyLevel(): number {
  if (isArenaMode()) return arenaEnemyLevel(arenaMatch());
  if (isDungeonMode()) {
    const levels = DUNGEONS[dungeonId()].floorLevels;
    return levels[Math.max(0, Math.min(levels.length - 1, diveFloorView()))] ?? ENEMY_GROWTH.tableLevel;
  }
  return ENEMY_GROWTH.tableLevel;
}

function speedKey(value: Speed): string {
  return value === 'instant' ? 'instant' : String(value);
}

function setSpeed(next: Speed): void {
  // A saved instant never survives outside the development entries: the speeds a player picks are the multipliers.
  const speed: Speed = next === 'instant' && !devToolsEnabled() ? 4 : next;
  fightSession().setSpeed(speed);
  setGuildPlaybackSpeed(speed);
  if (typeof speed === 'number' && pageData().speed !== speed) {
    pageData().speed = speed;
    writePageSave(pageData());
  }
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    const active = button.dataset.speed === speedKey(speed);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (speed === 'instant') endPlaybackNow();
}

// End the playback without motion: the same end the instant speed makes, while the speed itself stays what it was.
// Several groups out at once finish together.
function endPlaybackNow(): void {
  if (guildPlaybacksList().length > 1) {
    runPage().finishGuildBatch();
    return;
  }
  const guildDive = currentGuildDive();
  if (guildDive && !guildDive.end) {
    runPage().finishGuildDive();
    return;
  }
  const dive = currentDive();
  if (dive && !dive.end) runPage().finishDive();
  else if (fightSession().inProgress()) fightSession().finish();
}

// "結果へ" is for a match already won and for an "Again" replay. A first match and a dive have nothing to skip to.
function canSkipToResult(): boolean {
  if (screen() !== 'fight' || isDungeonMode() || isDiveMode()) return false;
  if (!fightSession().inProgress()) return false;
  if (replaying()) return true;
  return isArenaMode() && arenaMatchWon(guildArena().cleared, arenaMatch());
}

function updateSkipToResult(): void {
  $('glSkipToResult').hidden = !canSkipToResult();
}

function skipToResult(): void {
  if (!canSkipToResult()) return;
  endPlaybackNow();
  updateSkipToResult();
}

// The fight screen's member cards: the page hands the seats, faces, rules and counts to ui/fight/seats.ts.
function renderFightSeats(run: BattleRun | null = fightSession().run ?? fightSession().lastRun): void {
  paintFightSeats({
    party: activeParty(),
    allies: run?.allies ?? null,
    events: run?.events ?? null,
    allyAt: index => run?.allies[index] ?? null,
    memberAt: activeMember,
    memberNameAt: memberName,
    rulesAt: index => activeRules()[index] ?? [],
    fallbackAt: activeFallback,
    hits: fightSession().hits,
    litChip: (memberIndex, slotIndex) => fightSession().chipLit(memberIndex, slotIndex),
    acting: memberIndex => fightSession().memberActing(memberIndex),
    lastRuleAt: id => fightSession().lastRuleAt(id),
    selected: id => stageField()?.isSelected(id) ?? false,
    onToggleSelect: id => stageField()?.toggleSelect(id),
    text: ruleTextInput(),
    gaugeMax: run?.tune.gaugeMax ?? BATTLE_TUNE.gaugeMax,
    animate: fightSession().speed !== 'instant',
  });
}

function unitLabel(unit: BattleRun['allies'][number], run: BattleRun): string {
  const index = Number(unit.id.split('-').pop());
  if (unit.classKind) {
    const member = activeMember(index);
    if (member) return memberNameText(member);
    return t('builder.member', { className: t(`class.${unit.classKind}`), n: memberNumber(index) });
  }
  if (unit.enemyKind) {
    let number = 0;
    for (let i = 0; i <= index; i++) if (run.enemies[i].enemyKind === unit.enemyKind) number++;
    return t('builder.member', { className: t(`enemy.${unit.enemyKind}`), n: number });
  }
  return unit.id;
}

export {
  activeMember,
  activeParts,
  activeParty,
  activeRules,
  addDiveParty,
  battleBackdrop,
  battleInProgress,
  changed,
  clampSelection,
  currentOpponents,
  dungeonId,
  enterFight,
  focusWatchParty,
  guildPanes,
  isArenaMode,
  isDiveMode,
  isDungeonMode,
  leaveFight,
  memberConditionFor,
  moveFormationTo,
  nextLeagueMatch,
  openBuild,
  openDiveParty,
  openDungeonDeparture,
  openGuild,
  openGuildHome,
  openGuildTab,
  openLeagueMatch,
  openNextArenaMatch,
  rememberDivePartyAndReturn,
  renderArena,
  renderBoard,
  renderBuildScreen,
  renderBuildTitle,
  renderFightSeats,
  renderHits,
  renderLocation,
  renderParty,
  renderReach,
  replayRun,
  resumeGuildDive,
  returnGuildDive,
  sceneNow,
  selectMember,
  selectedLeagueData,
  setSpeed,
  showEnemyHelp,
  showLeagueMatches,
  skipToResult,
  startTrial,
  unitLabel,
  updateSkipToResult,
};
