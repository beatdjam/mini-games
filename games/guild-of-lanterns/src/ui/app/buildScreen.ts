// The one build screen for a league match, a dungeon departure and the trial: which sections show, their headings and the
// buttons' words.
import { el, t } from '@engine/core/index.ts';
import { leagueMatchIndexes } from '../../data/leagues.ts';
import { arenaMatchOpen, partySeats } from '../../logic/arena.ts';
import {
  arenaMatchIntro,
  buildHeading,
  buildScreenParts,
  type BuildHeadingInput,
  type BuildHeadingMode,
  type BuildScreenParts,
} from '../build/model.ts';
import {
  clampDiveFloorView,
  currentDivePartyId,
  renderDiveBoss,
  renderDiveNote,
  renderDivePicks,
  renderDiveRecord,
  renderDiveWear,
  renderDungeonFloors,
} from '../screens/departure.ts';
import { renderArenaReward } from '../screens/leagues.ts';
import { emptyDivePartyReason } from '../reasons.ts';
import { resultLossReasonTitle } from '../screens/result.ts';
import { currentGuildDive } from './runtime.ts';
import { arenaMatch, guildArena, pageData, setArenaMatch } from './state.ts';
import { isArenaMode, isDiveMode, isDungeonMode, dungeonId, selectedLeagueData } from './mode.ts';
import { activeParty, clampSelection } from './party.ts';
import { renderReach, renderParty } from './buildEdit.ts';
import { renderFoeSummary } from './buildFoes.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

function buildMode(): BuildHeadingMode {
  return isArenaMode() ? 'league' : isDungeonMode() ? 'dungeon' : isDiveMode() ? 'dive' : 'trial';
}

// What the one build screen reads: the way in, the league match, the dungeon and the encounter. The top row, the main
// button and the top band all come from it, so the way in changes nothing else on the screen.
export function buildInput(): BuildHeadingInput {
  return {
    mode: buildMode(),
    league: isArenaMode() ? selectedLeagueData() : null,
    matchIndex: arenaMatch(),
    dungeonId: dungeonId(),
    encounter: pageData().encounter,
  };
}

export function renderBuildScreen(): void {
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

export function renderBuildTitle(): void {
  $('glBuildTitle').textContent = buildHeading(buildInput());
}

export function labelControls(): void {
  const parts = buildScreenParts(buildInput());
  $('glBackToGuild').textContent = parts.back;
  $('glRememberParty').textContent = t('guild.divePartyRemember');
  $('glFight').textContent = parts.primary;
  $('glBatch').textContent = t(isDiveMode() ? 'battle.diveBatch' : 'battle.batch');
  $('glTestRun').textContent = t('arena.testRun');
}

export function renderArena(): void {
  const league = selectedLeagueData();
  const indexes = leagueMatchIndexes(league);
  if (!indexes.includes(arenaMatch()) || !arenaMatchOpen(guildArena().cleared, arenaMatch())) {
    setArenaMatch(indexes.find(index => index <= guildArena().cleared) ?? indexes[0] ?? 0);
  }
  renderArenaReward();
  $('glArena').hidden = $('glArenaReward').hidden;
}
