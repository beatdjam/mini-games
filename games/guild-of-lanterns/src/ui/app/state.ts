// The page's state: the save it opened, the screen and tab it shows, what the build screen has selected and the
// departure's draft. The page reads these through the functions below and changes them only through the set… functions.
// The saves are read when the page starts, so a test writes its save before it loads the game.
import { INITIAL_RETREAT, type ActionKind, type GambitCondition, type RetreatRule } from '../../data/gambits.ts';
import { LEAGUES, type League } from '../../data/leagues.ts';
import type { DungeonId, EnemyKind, Seat } from '../../data/types.ts';
import { firstOpenMatch, leagueConquered, type GuildProgress } from '../../logic/arena.ts';
import { loadGuildProgress } from '../arenaSave.ts';
import { loadPageSave, type PageSave } from '../save.ts';

// The page opens on the guild. A league opens the arena's builder, a dungeon opens the guild's dive builder, and the
// trial keeps the one battle.
export type PageMode = 'guild' | 'league' | 'trial' | 'dungeon';
// The guild's lists share the top tabs; a league, a dungeon or the trial opens the build screen, and the fight button
// opens the fight screen.
export type Screen = 'build' | 'fight';
// The five tabs along the bottom (or the top band on a wide screen). The companions and guild tabs hold a switch
// above their contents; the home, arena and dungeon tabs open their one screen directly.
export type GuildParentTab = 'home' | 'leagues' | 'dungeons' | 'roster' | 'guild';
export type GuildTab = 'leagues' | 'dungeons' | 'roster' | 'archive' | 'reception' | 'facilities' | 'shop';

// The destinations of each tab, and the tab a destination belongs to. The order is the order on the screen.
const GUILD_PARENT_TABS: Record<GuildParentTab, readonly GuildTab[]> = {
  home: [],
  leagues: ['leagues'],
  dungeons: ['dungeons'],
  roster: ['roster', 'archive'],
  guild: ['reception', 'shop', 'facilities'],
};
const GUILD_TAB_PARENTS: Record<GuildTab, Exclude<GuildParentTab, 'home'>> = {
  leagues: 'leagues',
  dungeons: 'dungeons',
  roster: 'roster',
  archive: 'roster',
  reception: 'guild',
  facilities: 'guild',
  shop: 'guild',
};

export function guildTabsFor(parent: GuildParentTab): readonly GuildTab[] {
  return GUILD_PARENT_TABS[parent];
}

export function guildParentOf(tab: GuildTab): Exclude<GuildParentTab, 'home'> {
  return GUILD_TAB_PARENTS[tab];
}

let pageSave: PageSave;
let guildProgress: GuildProgress;
let currentPageMode: PageMode = 'guild';
let currentScreen: Screen = 'build';
// The open top tab and the open small tab. The page opens on the home screen; each list tab keeps the small tab it had.
let currentGuildParent: GuildParentTab = 'home';
let currentGuildTab: GuildTab = 'leagues';
const rememberedGuildTabs: Record<Exclude<GuildParentTab, 'home'>, GuildTab> = {
  leagues: 'leagues',
  dungeons: 'dungeons',
  roster: 'roster',
  guild: 'reception',
};
let selectedLeagueId = '';
let currentArenaMatch = 0;
// The league whose match list the guild shows, or null while no league card has been opened.
let currentLeagueDetail: string | null = null;
// Whether the league list is asking before it wipes the guild's progress.
let resetConfirmingState = false;
// The match the fight on screen started, so "Again" replays it after a win moves the arena to the next match.
let lastArenaMatchState: number | null = null;
// Whether the playback on screen is an "Again" replay: only a replay and a match already won offer "結果へ".
let replayingState = false;
// The member whose rules the build screen shows, and the action whose reach the opponent row marks.
let selectedMemberIndexState = 0;
let reachMemberIndexState = 0;
let reachActionState: ActionKind = 'attack';
// The condition of the rule whose reach the board shows; the default attack looks for the nearest enemy.
let reachWhenState: GambitCondition | null = { kind: 'nearestEnemy' };
// The enemy token whose explanation took the rules column's place. An ally's token puts the rules back.
let enemyHelpState: { seat: number; kind: EnemyKind; count: number } | null = null;
// The guild's dive in progress, its dungeon and the party's retreat rows. The departure screen keeps the rows until the
// dive starts.
let diveDungeonState: DungeonId = 'forest';
let diveRetreatState: RetreatRule[] = [cloneRetreat(INITIAL_RETREAT)];
let diveRescueFloorState: number | null = null;
// The remembered party the departure screen builds, or null when it opens a dungeon's own departure without one.
let divePartyIdState: string | null = null;
// The departure screen's own choice of members and seats. It starts from the arena party and leaves the arena alone.
let divePicksState: string[] = [];
let divePickSeatsState: Record<string, Seat> = {};
let diveFloorViewState = 0;

// Read the saves the page opens and set the league and match the guild shows first. Call once from startPage.
export function loadPageState(): void {
  pageSave = loadPageSave();
  guildProgress = loadGuildProgress();
  selectedLeagueId = firstOpenLeague().id;
  currentArenaMatch = firstOpenMatch(guildProgress.cleared, selectedLeagueId);
}

// The first league not yet conquered, or the last one when every league is done.
export function firstOpenLeague(): League {
  return LEAGUES.find(entry => !leagueConquered(guildProgress.cleared, entry)) ?? LEAGUES[LEAGUES.length - 1]!;
}

export function cloneRetreat(rule: RetreatRule): RetreatRule {
  switch (rule.when.kind) {
    case 'reachedFloor':
      return { when: { kind: rule.when.kind, floor: rule.when.floor } };
    case 'allyHpBelow':
    case 'anyAllyHpBelow':
    case 'mageMpBelow':
    case 'carryAtLeast':
      return { when: { kind: rule.when.kind, pct: rule.when.pct } };
    case 'nextFloorOmen':
      return { when: { kind: rule.when.kind, omen: rule.when.omen } };
    default:
      return { when: { kind: rule.when.kind } };
  }
}

export function pageData(): PageSave {
  return pageSave;
}

export function guildArena(): GuildProgress {
  return guildProgress;
}

export function pageMode(): PageMode {
  return currentPageMode;
}

export function screen(): Screen {
  return currentScreen;
}

export function guildTab(): GuildTab {
  return currentGuildTab;
}

export function guildParentTab(): GuildParentTab {
  return currentGuildParent;
}

export function selectedLeague(): string {
  return selectedLeagueId;
}

export function arenaMatch(): number {
  return currentArenaMatch;
}

export function leagueDetail(): string | null {
  return currentLeagueDetail;
}

export function resetConfirming(): boolean {
  return resetConfirmingState;
}

export function lastArenaMatch(): number | null {
  return lastArenaMatchState;
}

export function replaying(): boolean {
  return replayingState;
}

export function selectedMemberIndex(): number {
  return selectedMemberIndexState;
}

export function reachMemberIndex(): number {
  return reachMemberIndexState;
}

export function reachAction(): ActionKind {
  return reachActionState;
}

export function reachWhen(): GambitCondition | null {
  return reachWhenState;
}

export function enemyHelp(): { seat: number; kind: EnemyKind; count: number } | null {
  return enemyHelpState;
}

export function diveDungeon(): DungeonId {
  return diveDungeonState;
}

export function diveRetreat(): RetreatRule[] {
  return diveRetreatState;
}

export function diveRescueFloor(): number | null {
  return diveRescueFloorState;
}

export function divePartyId(): string | null {
  return divePartyIdState;
}

export function divePicks(): string[] {
  return divePicksState;
}

export function divePickSeats(): Record<string, Seat> {
  return divePickSeatsState;
}

export function diveFloorView(): number {
  return diveFloorViewState;
}

export function setPageMode(next: PageMode): void {
  currentPageMode = next;
}

export function setScreen(next: Screen): void {
  currentScreen = next;
}

// A destination opens its tab too, so a jump straight to a destination lands where that destination is now.
export function setGuildTab(next: GuildTab): void {
  const parent = guildParentOf(next);
  currentGuildTab = next;
  currentGuildParent = parent;
  rememberedGuildTabs[parent] = next;
}

// Switching tabs opens the destination that tab had open the last time.
export function setGuildParentTab(next: GuildParentTab): void {
  currentGuildParent = next;
  if (next !== 'home') currentGuildTab = rememberedGuildTabs[next];
}

export function setSelectedLeague(id: string): void {
  selectedLeagueId = id;
}

export function setArenaMatch(index: number): void {
  currentArenaMatch = index;
}

export function setLeagueDetail(id: string | null): void {
  currentLeagueDetail = id;
}

export function setResetConfirming(next: boolean): void {
  resetConfirmingState = next;
}

export function setLastArenaMatch(index: number | null): void {
  lastArenaMatchState = index;
}

export function setReplaying(value: boolean): void {
  replayingState = value;
}

export function setSelectedMemberIndex(index: number): void {
  selectedMemberIndexState = index;
}

export function setReachMemberIndex(index: number): void {
  reachMemberIndexState = index;
}

export function setReachAction(action: ActionKind): void {
  reachActionState = action;
}

export function setReachWhen(condition: GambitCondition | null): void {
  reachWhenState = condition;
}

export function setEnemyHelp(next: { seat: number; kind: EnemyKind; count: number } | null): void {
  enemyHelpState = next;
}

export function setDiveDungeon(id: DungeonId): void {
  diveDungeonState = id;
}

export function setDiveRetreat(rows: RetreatRule[]): void {
  diveRetreatState = rows;
}

export function setDiveRescueFloor(floor: number | null): void {
  diveRescueFloorState = floor;
}

export function setDivePartyId(id: string | null): void {
  divePartyIdState = id;
}

export function setDivePicks(next: string[]): void {
  divePicksState = next;
}

export function setDivePickSeats(seats: Record<string, Seat>): void {
  divePickSeatsState = seats;
}

export function setDiveFloorView(floor: number): void {
  diveFloorViewState = floor;
}

export function setArena(next: GuildProgress): void {
  guildProgress = next;
}
