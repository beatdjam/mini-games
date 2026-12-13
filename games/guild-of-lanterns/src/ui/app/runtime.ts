// The page's running handles: the stage, the build board, the fight's playback and the dive under way. boot.ts makes
// them when the page starts and the other app files read them here, so the app's files do not import each other.
import type { DiveState, GuildDive } from '../../logic/dive.ts';
import type { BuildBoard } from '../board.ts';
import type { BattleField } from '../field.ts';
import type { FightSession } from '../fight/session.ts';

let stage: BattleField | null = null;
let board: BuildBoard | null = null;
let playback: FightSession | null = null;
let dive: DiveState | null = null;
let guildDive: GuildDive | null = null;

export function stageField(): BattleField | null {
  return stage;
}

export function setStageField(next: BattleField | null): void {
  stage = next;
}

export function buildBoard(): BuildBoard | null {
  return board;
}

export function setBuildBoard(next: BuildBoard | null): void {
  board = next;
}

// The playback: boot.ts makes it with the page's hooks before the first screen draws.
export function fightSession(): FightSession {
  if (!playback) throw new Error('the fight session is not ready');
  return playback;
}

export function setFightSession(next: FightSession): void {
  playback = next;
}

export function currentDive(): DiveState | null {
  return dive;
}

export function setCurrentDive(next: DiveState | null): void {
  dive = next;
}

export function currentGuildDive(): GuildDive | null {
  return guildDive;
}

export function setCurrentGuildDive(next: GuildDive | null): void {
  guildDive = next;
}
