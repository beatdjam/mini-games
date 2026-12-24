// What the page is open on: the guild, a league match, a dungeon or the trial, and what follows from that: the dungeon,
// the league, the opponents and their level, the battlefield and the song. This file only reads the state.
import { ENEMY_GROWTH } from '../../data/growth.ts';
import { arenaEnemyLevel } from '../../logic/growth.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import { LEAGUES, type League } from '../../data/leagues.ts';
import { isStrongMatch, sceneMusic, type MusicScene } from '../../data/music.ts';
import type { DungeonId, EnemySpawn } from '../../data/types.ts';
import {
  BATTLE_DUNGEON_BACKDROPS,
  BATTLE_ENCOUNTER_BACKDROPS,
  BATTLE_LEAGUE_BACKDROPS,
  BATTLE_MATCH_BACKDROPS,
  type BattleBackdropId,
} from '../../data/view.ts';
import { leagueNextMatch } from '../screens/leagues.ts';
import type { ScreenSong } from './music.ts';
import {
  arenaMatch,
  diveDungeon,
  diveFloorView,
  guildArena,
  pageData,
  pageMode,
  screen,
  selectedLeague,
} from './state.ts';

export function isGuildMode(): boolean {
  return pageMode() === 'guild';
}

export function isArenaMode(): boolean {
  return pageMode() === 'league';
}

export function isDiveMode(): boolean {
  return pageMode() === 'trial' && pageData().dungeon !== 'single';
}

// The guild's dive: the departure builder and the playback both keep this mode.
export function isDungeonMode(): boolean {
  return pageMode() === 'dungeon';
}

export function dungeonId(): DungeonId {
  if (isDungeonMode()) return diveDungeon();
  const location = pageData().dungeon;
  return location === 'single' || location === 'arena' ? 'forest' : location;
}

export function selectedLeagueData(): League {
  return LEAGUES.find(league => league.id === selectedLeague()) ?? LEAGUES[0]!;
}

// The open match of the chosen league, or null when every match in it is won.
export function nextLeagueMatch(): number | null {
  return leagueNextMatch(guildArena(), selectedLeagueData());
}

// The screen's song: the guild, the build screen and the dungeon's departure have their own, and a fight takes its
// battlefield's colour. A strong fight is the fight's own strong arrangement, not the engine's boss arrangement.
export function sceneNow(): ScreenSong {
  let scene: MusicScene = 'guild';
  if (!isGuildMode()) {
    if (isDungeonMode() || isDiveMode()) scene = screen() === 'build' ? 'dungeon' : 'fight';
    else if (screen() === 'build') scene = 'build';
    else scene = isArenaMode() && isStrongMatch(arenaMatch()) ? 'strong' : 'fight';
  }
  return { name: sceneMusic(scene, battleBackdrop()), boss: false };
}

// A match picks its own battlefield; a match with no entry uses the league's default. The trial borrows the nearest
// encounter's field, and a dive walks its dungeon's own field.
export function battleBackdrop(): BattleBackdropId {
  if (isArenaMode()) {
    const match = ARENA_MATCHES[arenaMatch()];
    const own = match ? BATTLE_MATCH_BACKDROPS[match.id] : undefined;
    return own ?? BATTLE_LEAGUE_BACKDROPS[selectedLeagueData().id] ?? 'yard';
  }
  if (isDungeonMode() || isDiveMode()) return BATTLE_DUNGEON_BACKDROPS[dungeonId()] ?? 'forest';
  return BATTLE_ENCOUNTER_BACKDROPS[pageData().encounter] ?? 'yard';
}

// The attributes of the opponents the builder shows: the arena's chosen match, the departure's chosen floor, or the
// one encounter.
export function currentOpponents(): readonly EnemySpawn[] {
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
export function currentEnemyLevel(): number {
  if (isArenaMode()) return arenaEnemyLevel(arenaMatch());
  if (isDungeonMode()) {
    const levels = DUNGEONS[dungeonId()].floorLevels;
    return levels[Math.max(0, Math.min(levels.length - 1, diveFloorView()))] ?? ENEMY_GROWTH.tableLevel;
  }
  return ENEMY_GROWTH.tableLevel;
}
