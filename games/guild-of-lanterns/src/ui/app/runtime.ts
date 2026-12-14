// The page's running handles: the stage, the build board, the fight's playback and the dives under way. boot.ts makes
// them when the page starts and the other app files read them here, so the app's files do not import each other. A batch
// keeps one playback for each party and one speed for all of them.
import type { DiveState, GuildDive } from '../../logic/dive.ts';
import type { BuildBoard } from '../board.ts';
import type { BattleField } from '../field.ts';
import type { FightSession, Speed } from '../fight/session.ts';

let stage: BattleField | null = null;
let board: BuildBoard | null = null;
let playback: FightSession | null = null;
let dive: DiveState | null = null;

// One party's playback: the dive it runs, the session that steps and draws it, and the lines its battle has logged.
export interface GuildPlayback {
  partyId: string;
  dive: GuildDive;
  session: FightSession;
  log: HTMLElement[];
}

const guildPlaybacks = new Map<string, GuildPlayback>();
let focusedParty: string | null = null;
let watching = false;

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

// The party whose battle the page shows. A single dive focuses its only party.
export function currentGuildDive(): GuildDive | null {
  return focusedParty === null ? null : (guildPlaybacks.get(focusedParty)?.dive ?? null);
}

// Put a dive on the page. The page's own session runs it until a batch gives each party its own.
export function setCurrentGuildDive(next: GuildDive | null): void {
  if (!next) {
    clearGuildPlaybacks();
    return;
  }
  const partyId = guildPartyKey(next);
  const held = guildPlaybacks.get(partyId);
  if (held) {
    held.dive = next;
    focusedParty = partyId;
    return;
  }
  const session = playback;
  if (!session) throw new Error('the fight session is not ready');
  guildPlaybacks.set(partyId, { partyId, dive: next, session, log: [] });
  focusedParty = partyId;
}

// Stop every party's timers and forget them, so leaving the fight clears the batch as a whole.
export function clearGuildPlaybacks(): void {
  for (const entry of guildPlaybacks.values()) entry.session.clear();
  guildPlaybacks.clear();
  focusedParty = null;
  watching = false;
}

// A party's playback, or null when the page does not hold it.
export function guildPlayback(partyId: string): GuildPlayback | null {
  return guildPlaybacks.get(partyId) ?? null;
}

// Every party's playback, in the order the batch added them.
export function guildPlaybacksList(): GuildPlayback[] {
  return [...guildPlaybacks.values()];
}

// Give a party its own playback. A second call for the same party replaces the dive and session. The batch opens on
// the watch screen, so no party takes the page's own stage until the player picks one.
export function setGuildPlayback(entry: GuildPlayback): void {
  guildPlaybacks.set(entry.partyId, entry);
}

export function focusedGuildParty(): string | null {
  return focusedParty;
}

export function setFocusedGuildParty(partyId: string | null): void {
  focusedParty = partyId !== null && guildPlaybacks.has(partyId) ? partyId : null;
  if (focusedParty !== null) watching = false;
}

// The watch screen: every party's small battle in one frame. The player leaves it for one party's own fight screen.
export function watchVisible(): boolean {
  return watching;
}

export function setWatchVisible(next: boolean): void {
  watching = next;
}

export function removeGuildPlayback(partyId: string): void {
  guildPlaybacks.delete(partyId);
  if (focusedParty === partyId) focusedParty = null;
}

// The speed is one for the whole batch: every party's session takes the same step.
export function setGuildPlaybackSpeed(speed: Speed): void {
  for (const entry of guildPlaybacks.values()) entry.session.setSpeed(speed);
}

// Is any party's battle still playing: the page asks before it leaves the fight screen.
export function guildPlaybackInProgress(): boolean {
  for (const entry of guildPlaybacks.values()) if (entry.session.inProgress()) return true;
  return false;
}

// The key a dive goes by: the remembered party it set out from, or one key for a single dive.
function guildPartyKey(dive: GuildDive): string {
  return dive.partyId ?? 'guild-dive';
}
