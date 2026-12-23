// The guild's league tab: the league cards, the open league's match list, the reward line on the build screen and the
// reset row that wipes the guild. The choices are pure models; the draw functions below make the DOM from them.
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES, type ArenaMatch, type ArenaPart } from '../../data/arena.ts';
import { BOSSES } from '../../data/bosses.ts';
import { ARENA_ENEMY_LEVELS } from '../../data/growth.ts';
import { LEAGUES, leagueMatchIndexes, leagueRewardParts, matchGrantsReward, type League } from '../../data/leagues.ts';
import type { EnemyKind } from '../../data/types.ts';
import { BATTLE_LEAGUE_BACKDROPS, type BattleBackdropId } from '../../data/view.ts';
import {
  arenaMatchOpen,
  arenaMatchWon,
  firstOpenMatch,
  guildLevelCap,
  leagueBossGateMissing,
  leagueConquered,
  leagueOpen,
  leaguePreviousCleared,
  leagueProgress,
  memberDef,
  type GuildProgress,
} from '../../logic/arena.ts';
import {
  arenaMatch,
  firstOpenLeague,
  guildArena,
  leagueDetail,
  resetConfirming,
  selectedLeague,
  setArena,
  setArenaMatch,
  setLeagueDetail,
  setResetConfirming,
  setSelectedLeague,
} from '../app/state.ts';
import { resetGuildProgress } from '../arenaSave.ts';
import { backdropSourceUrl } from '../fight/backdrop.ts';
import { memberPortraitUrl } from '../members.ts';
import { foeSourceUrl } from '../monsters.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { reasonNode } from '../reasons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// A league's card is open to play, conquered, or still locked. The backdrop names are provisional (仮).
const LEAGUE_BACKDROP_FALLBACK: BattleBackdropId = 'yard';

export type LeagueCardState = 'open' | 'conquered' | 'locked';

export interface LeagueFoe {
  kind: EnemyKind;
  alt: string;
}

export interface LeagueRewardPreview {
  recruit: string | null;
  recruitTitle: string;
  hiddenMark: string;
  names: string;
}

export interface LeagueCardModel {
  id: string;
  state: LeagueCardState;
  selected: boolean;
  name: string;
  theme: string;
  mark: string;
  progress: string;
  enemyLevel: string;
  capLine: string | null;
  lockReason: string | null;
  foes: LeagueFoe[];
  reward: LeagueRewardPreview;
  backdrop: BattleBackdropId;
}

// The four cards: each one's open/conquered/locked state, its reward, the enemies' level, the cap its conquest raises,
// and the enemy faces in the arena's order.
export function leagueCardsModel(arena: GuildProgress, selected: string): LeagueCardModel[] {
  return LEAGUES.map(league => {
    const state = leagueCardState(arena, league);
    const open = state !== 'locked';
    const progress = leagueProgress(arena, league);
    const at = LEAGUES.indexOf(league);
    const cap = guildLevelCap(at + 1);
    return {
      id: league.id,
      state,
      selected: league.id === selected,
      name: t(`league.${league.id}`),
      theme: t(`league.${league.id}.theme`),
      mark: t(state === 'conquered' ? 'guild.conquered' : open ? 'guild.open' : 'guild.locked'),
      progress: t('guild.leagueMatches', { won: progress.won, total: progress.total }),
      enemyLevel: leagueEnemyLevel(league),
      capLine: state !== 'conquered' && cap > guildLevelCap(at) ? t('guild.conquestCap', { n: cap }) : null,
      lockReason: state === 'locked' ? leagueLockReason(arena, league) : null,
      foes: leagueEnemyKinds(league).map(kind => ({ kind, alt: open ? t(`enemy.${kind}`) : '' })),
      reward: leagueRewardPreviewModel(arena, league),
      backdrop: BATTLE_LEAGUE_BACKDROPS[league.id] ?? LEAGUE_BACKDROP_FALLBACK,
    };
  });
}

// The level the league's matches fight at, from its first match to its highest.
function leagueEnemyLevel(league: League): string {
  const range = ARENA_ENEMY_LEVELS[league.id];
  if (range.start === range.max) return t('guild.enemyLevelOne', { n: range.start });
  return t('guild.enemyLevel', { min: range.start, max: range.max });
}

function leagueCardState(arena: GuildProgress, league: League): LeagueCardState {
  if (leagueConquered(arena.cleared, league)) return 'conquered';
  return leagueOpen(arena.cleared, league, arena.bosses) ? 'open' : 'locked';
}

// What still stops a locked league: the league before it, its dungeon boss, or both.
function leagueLockReason(arena: GuildProgress, league: League): string | null {
  const missing: string[] = [];
  if (!leaguePreviousCleared(arena.cleared, league)) missing.push(t('reason.leagueLocked'));
  const boss = leagueBossGateMissing(league, arena.bosses);
  if (boss) missing.push(t('reason.leagueBossGate', { boss: t(`enemy.${BOSSES[boss].enemy}`) }));
  return missing.length > 0 ? missing.join(t('list.sep')) : null;
}

// The enemy kinds a league's matches bring, in the order they first appear.
export function leagueEnemyKinds(league: League): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const index of leagueMatchIndexes(league)) {
    for (const spawn of ARENA_MATCHES[index]?.enemies ?? []) {
      if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
    }
  }
  return kinds;
}

// The conquest preview: the recruit stays a hidden portrait, and the parts follow as one line of names.
function leagueRewardPreviewModel(arena: GuildProgress, league: League): LeagueRewardPreview {
  return {
    recruit: league.recruit ? memberPortraitUrl(memberDef(arena, league.recruit)) : null,
    recruitTitle: t('guild.leagueRecruit'),
    hiddenMark: t('guild.leagueRewardHidden'),
    names: leagueRewardParts(league).map(arenaPartName).join(t('guild.metaSep')),
  };
}

export interface LeagueMatchRowModel {
  index: number;
  position: number;
  name: string;
  won: boolean;
  open: boolean;
  current: boolean;
  disabled: boolean;
  mark: string;
  foes: LeagueFoe[];
  trait: string | null;
  reward: string | null;
  lockReason: string | null;
}

export interface LeagueMatchesModel {
  heading: string;
  rows: LeagueMatchRowModel[];
  current: number | null;
  main: { index: number; label: string } | null;
  confirming: boolean;
  hint: string;
}

// The open league's match list: each row's state and faces, the next match still to win, and the reset's question.
export function leagueMatchesModel(
  arena: GuildProgress,
  detail: string | null,
  confirming: boolean,
): LeagueMatchesModel | null {
  const league = detail ? LEAGUES.find(item => item.id === detail) : null;
  if (!league) return null;
  const progress = leagueProgress(arena, league);
  const current = leagueNextMatch(arena, league);
  const mainMatch = current === null ? null : ARENA_MATCHES[current];
  return {
    heading: t('guild.leagueProgress', {
      league: t(`league.${league.id}`),
      won: progress.won,
      total: progress.total,
    }),
    rows: leagueMatchIndexes(league).map((index, position) =>
      leagueMatchRowModel(arena, index, position, index === current),
    ),
    current,
    main:
      current !== null && mainMatch
        ? { index: current, label: t('guild.matchGo', { match: t(`arena.match.${mainMatch.id}`) }) }
        : null,
    confirming,
    hint: t('guild.leagueHint'),
  };
}

// The next match of a league still to win: the one whose row draws the thin amber line and whose name the main button
// carries. A league with every match won has none.
export function leagueNextMatch(arena: GuildProgress, league: League): number | null {
  return (
    leagueMatchIndexes(league).find(
      index => arenaMatchOpen(arena.cleared, index) && !arenaMatchWon(arena.cleared, index),
    ) ?? null
  );
}

function leagueMatchRowModel(
  arena: GuildProgress,
  index: number,
  position: number,
  current: boolean,
): LeagueMatchRowModel {
  const match = ARENA_MATCHES[index];
  const won = arenaMatchWon(arena.cleared, index);
  const open = arenaMatchOpen(arena.cleared, index);
  return {
    index,
    position,
    name: match ? t(`arena.match.${match.id}`) : '',
    won,
    open,
    current,
    disabled: !open || !match,
    mark: won ? t('arena.won') : open ? t('arena.open') : t('arena.locked'),
    foes: (match ? matchEnemyKinds(match) : []).map(kind => ({ kind, alt: t(`enemy.${kind}`) })),
    trait: open && match ? t(`arena.match.${match.id}.trait`) : null,
    reward:
      match && matchGrantsReward(index) && match.reward.length > 0
        ? t('arena.rewardWon', { parts: match.reward.map(arenaPartLabel).join(t('list.sep')) })
        : null,
    lockReason: open ? null : t('guild.matchLockedReason'),
  };
}

function matchEnemyKinds(match: ArenaMatch): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const spawn of match.enemies) {
    if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
  }
  return kinds;
}

export interface ArenaRewardModel {
  title: string;
  parts: string;
  taken: boolean;
}

// The chosen match's reward above the build screen, or null when the match carries none.
export function arenaRewardModel(arena: GuildProgress, matchIndex: number): ArenaRewardModel | null {
  const match = ARENA_MATCHES[matchIndex];
  if (!match || !matchGrantsReward(matchIndex) || match.reward.length === 0) return null;
  return {
    title: t('arena.rewardTitle'),
    parts: match.reward.map(arenaPartLabel).join(t('list.sep')),
    taken: arenaMatchWon(arena.cleared, matchIndex),
  };
}

export function renderLeagues(): void {
  const box = $('glLeagues');
  box.replaceChildren();
  for (const card of leagueCardsModel(guildArena(), selectedLeague())) {
    box.append(leagueCard(card));
  }
}

function leagueCard(card: LeagueCardModel): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'league gl-panel';
  button.dataset.league = card.id;
  button.disabled = card.state === 'locked';
  if (card.state === 'conquered') button.classList.add('conquered');
  else if (card.state === 'open') button.classList.add('open');
  if (card.state === 'locked') button.classList.add('locked');
  if (card.selected) button.classList.add('selected');
  // The lamp lights for a league that can be played, burns brightest once conquered, and stays dark under a lock.
  const lamp = document.createElement('span');
  lamp.className = 'league-lamp';
  lamp.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'league-name';
  name.textContent = card.name;
  const mark = document.createElement('span');
  mark.className = 'league-mark';
  mark.textContent = card.mark;
  const head = document.createElement('span');
  head.className = 'league-head';
  head.append(lamp, name, mark);
  const theme = document.createElement('span');
  theme.className = 'league-theme';
  theme.textContent = card.theme;
  const lockReason = reasonNode(card.lockReason);
  const foot = document.createElement('span');
  foot.className = 'league-foot';
  const stats = document.createElement('span');
  stats.className = 'league-stats';
  const meta = document.createElement('span');
  meta.className = 'league-meta';
  meta.textContent = card.progress;
  const level = document.createElement('span');
  level.className = 'league-level';
  level.textContent = card.enemyLevel;
  stats.append(meta, level);
  const reward = document.createElement('span');
  reward.className = 'league-reward-group';
  const rewardLabel = document.createElement('span');
  rewardLabel.className = 'league-reward-label';
  rewardLabel.textContent = t('guild.conquest.title');
  reward.append(rewardLabel, leagueRewardPreview(card.reward));
  if (card.capLine) {
    const cap = document.createElement('span');
    cap.className = 'league-cap';
    cap.textContent = card.capLine;
    reward.append(cap);
  }
  reward.title = reward.textContent ?? '';
  foot.append(stats, reward);
  const body = document.createElement('span');
  body.className = 'league-body';
  body.append(head, theme);
  if (lockReason) body.append(lockReason);
  body.append(leagueFoeList(card.foes), foot);
  button.append(leagueArt(card.backdrop), body);
  return button;
}

// The enemy faces on a league's card: small pixel pictures, dark shapes alone while the league stays locked.
function leagueFoeList(foes: readonly LeagueFoe[]): HTMLElement {
  const list = document.createElement('span');
  list.className = 'league-foes';
  for (const foe of foes) {
    const tile = document.createElement('span');
    tile.className = 'league-foe';
    tile.append(faceImage({ src: foeSourceUrl(foe.kind), alt: foe.alt }));
    list.append(tile);
  }
  return list;
}

// What conquering the league brings: the companion stays a dark portrait behind a question mark, and the parts
// follow as one line of names. The line keeps the full list in its title.
function leagueRewardPreview(model: LeagueRewardPreview): HTMLElement {
  const row = document.createElement('span');
  row.className = 'league-reward';
  if (model.recruit) {
    const tile = document.createElement('span');
    tile.className = 'league-recruit';
    tile.title = model.recruitTitle;
    const image = faceImage({ src: model.recruit });
    const mark = document.createElement('span');
    mark.className = 'league-recruit-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = model.hiddenMark;
    tile.append(image, mark);
    row.append(tile);
  }
  if (model.names.length > 0) {
    const text = document.createElement('span');
    text.className = 'league-reward-text';
    text.textContent = model.names;
    text.title = model.names;
    row.append(text);
  }
  return row;
}

// The league's battlefield laid under the top of its card: bright while the league can be played, grey and dark
// under a lock.
function leagueArt(backdrop: BattleBackdropId): HTMLElement {
  const art = document.createElement('span');
  art.className = 'league-art';
  art.setAttribute('aria-hidden', 'true');
  art.append(faceImage({ src: backdropSourceUrl(backdrop) }));
  return art;
}

export function renderLeagueMatches(): void {
  const box = $('glLeagueMatches');
  const split = $('glLeagueSplit');
  const model = leagueMatchesModel(guildArena(), leagueDetail(), resetConfirming());
  box.replaceChildren();
  if (!model) {
    box.hidden = true;
    split.classList.remove('detail');
    return;
  }
  box.hidden = false;
  split.classList.add('detail');
  const head = heading(model.heading, 'league-matches-head gl-head');
  const list = document.createElement('div');
  list.className = 'league-match-list';
  for (const row of model.rows) list.append(leagueMatchRow(row));
  box.append(head, list, leagueActions(model), leagueHint(model.hint));
}

function leagueActions(model: LeagueMatchesModel): HTMLElement {
  const row = document.createElement('div');
  row.className = 'league-actions';
  if (model.main) {
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'league-go gl-btn gl-btn-main';
    go.dataset.matchGo = String(model.main.index);
    go.textContent = model.main.label;
    row.append(go);
  }
  row.append(leagueResetRow(model.confirming));
  return row;
}

// The one line under the match list: what a player does next and what the guild gains.
function leagueHint(text: string): HTMLElement {
  const hint = document.createElement('div');
  hint.className = 'league-hint';
  hint.textContent = text;
  return hint;
}

function leagueMatchRow(model: LeagueMatchRowModel): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'league-match';
  button.dataset.match = String(model.index);
  button.disabled = model.disabled;
  if (model.won) button.classList.add('won');
  if (!model.open) button.classList.add('locked');
  if (model.current) button.classList.add('current');
  const number = document.createElement('span');
  number.className = 'league-match-num';
  number.textContent = String(model.position + 1);
  const name = document.createElement('span');
  name.className = 'league-match-name';
  name.textContent = model.name;
  const mark = document.createElement('span');
  mark.className = 'league-match-mark';
  mark.textContent = model.mark;
  const detail = document.createElement('span');
  detail.className = 'league-match-detail';
  const foes = document.createElement('span');
  foes.className = 'league-match-foes';
  for (const foe of model.foes) {
    const tile = document.createElement('span');
    tile.className = 'league-match-foe';
    tile.append(faceImage({ src: foeSourceUrl(foe.kind), alt: foe.alt }));
    foes.append(tile);
  }
  detail.append(foes);
  if (model.reward !== null) {
    const reward = document.createElement('span');
    reward.className = 'league-match-reward';
    reward.textContent = model.reward;
    detail.append(reward);
  }
  if (model.trait !== null) {
    const trait = document.createElement('span');
    trait.className = 'league-match-trait';
    trait.textContent = model.trait;
    detail.append(trait);
  }
  if (model.lockReason !== null) {
    const lockReason = document.createElement('span');
    lockReason.className = 'league-match-lock-reason';
    lockReason.textContent = model.lockReason;
    detail.append(lockReason);
  }
  button.append(number, name, mark, detail);
  return button;
}

// "Start over" waits under the match list and asks before wiping the guild's progress.
function leagueResetRow(confirming: boolean): HTMLElement {
  const row = document.createElement('div');
  row.className = 'league-reset';
  if (confirming) {
    const ask = document.createElement('span');
    ask.className = 'league-reset-ask';
    ask.textContent = t('arena.resetConfirm');
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.id = 'glArenaResetYes';
    yes.dataset.resetYes = '';
    yes.textContent = t('arena.reset');
    const no = document.createElement('button');
    no.type = 'button';
    no.id = 'glArenaResetNo';
    no.dataset.resetNo = '';
    no.textContent = t('arena.cancel');
    row.append(ask, yes, no);
  } else {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'glArenaReset';
    button.textContent = t('arena.reset');
    row.append(button);
  }
  return row;
}

export function renderArenaReward(): void {
  const box = $('glArenaReward');
  box.replaceChildren();
  const model = arenaRewardModel(guildArena(), arenaMatch());
  if (!model) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const title = document.createElement('div');
  title.className = 'arena-reward-title';
  title.textContent = model.title;
  box.append(title);
  const line = document.createElement('div');
  line.className = 'arena-reward-parts';
  line.textContent = model.parts;
  box.append(line);
  if (model.taken) {
    const taken = document.createElement('div');
    taken.className = 'arena-reward-taken';
    taken.textContent = t('arena.rewardTaken');
    box.append(taken);
  }
}

// "Start over" wipes the guild and leaves the first league's first match open. The page owns the battle reset and the
// redraw, so they come in as callbacks.
export function resetArena(resetBattle: () => void, renderLocation: () => void): void {
  setArena(resetGuildProgress());
  setSelectedLeague(firstOpenLeague().id);
  setLeagueDetail(selectedLeague());
  setArenaMatch(firstOpenMatch(guildArena().cleared, selectedLeague()));
  setResetConfirming(false);
  resetBattle();
  renderLocation();
}

// The reward's parts as one-word names for the match list and the build screen.
function arenaPartLabel(part: ArenaPart): string {
  switch (part.kind) {
    case 'condition':
      return t(`condition.${part.condition}`);
    case 'action':
      return t(`action.${part.action}`);
    case 'slots':
      return t('arena.part.slot', { n: part.slots });
    case 'seats':
      return t('arena.part.seat', { n: part.seats });
    case 'ally':
      return t('arena.part.ally', { className: t(`class.${part.ally.classKind}`), row: t(`row.${part.ally.row}`) });
  }
}

// The reveal names a part apart from its kind, so "an ally" does not read as "Ally: swordsman".
export function arenaPartName(part: ArenaPart): string {
  switch (part.kind) {
    case 'condition':
      return t(`condition.${part.condition}`);
    case 'action':
      return t(`action.${part.action}`);
    case 'slots':
      return t('arena.part.slot', { n: part.slots });
    case 'seats':
      return t('arena.part.seat', { n: part.seats });
    case 'ally':
      return t('arena.reveal.allyName', {
        className: t(`class.${part.ally.classKind}`),
        row: t(`row.${part.ally.row}`),
      });
  }
}
