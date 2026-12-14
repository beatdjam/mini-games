// The watch screen: every party's small battle in one frame, each with its name, dungeon and floor, its members' thin HP
// bands and the mark of what it just did. A press opens one party's own fight screen. The stage's drawing is in
// ui/fight/miniStage.ts; this file makes the cards and keeps them up to date.
import { el, t } from '@engine/core/index.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import type { ClassKind, DungeonId } from '../../data/types.ts';
import type { GuildDive, GuildDiveMember } from '../../logic/dive.ts';
import { guildDiveMaxes } from '../../logic/guildDive.ts';
import { memberDef, type GuildProgress } from '../../logic/arena.ts';
import type { BattleRun } from '../../logic/battle.ts';
import { memberFaceUrl, memberNameById } from '../members.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import type { GuildPlayback } from '../app/runtime.ts';
import { MiniStage } from '../fight/miniStage.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export type WatchMarkTone = 'break' | 'retreat' | 'wipe' | 'clear';

export interface WatchMarkModel {
  text: string;
  tone: WatchMarkTone;
}

export interface WatchMemberModel {
  id: string;
  name: string;
  seat: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  face: string | null;
  classKind: ClassKind;
}

export interface WatchPartyModel {
  partyId: string;
  name: string;
  place: string;
  mark: WatchMarkModel | null;
  members: WatchMemberModel[];
  dungeon: DungeonId;
}

const stages = new Map<string, MiniStage>();

// What one party's card says: its place in the batch, where it is, what it just did and the party's carried HP.
export function watchPartyModel(
  arena: GuildProgress,
  entry: GuildPlayback,
  index: number,
  run: BattleRun | null = null,
): WatchPartyModel {
  const dive = entry.dive;
  const maxes = guildDiveMaxes(arena, dive);
  return {
    partyId: entry.partyId,
    name: t('guild.divePartyName', { n: index + 1 }),
    place: t('dive.status', {
      dungeon: t(`dungeon.${dive.dungeon}`),
      floor: Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length),
      total: DUNGEONS[dive.dungeon].floors.length,
    }),
    mark: watchMark(dive),
    members: dive.members.map((member, at) => watchMember(arena, member, maxes[at]?.hp ?? 1, run?.allies[at])),
    dungeon: dive.dungeon,
  };
}

function watchMember(
  arena: GuildProgress,
  member: GuildDiveMember,
  maxHp: number,
  ally: BattleRun['allies'][number] | undefined,
): WatchMemberModel {
  return {
    id: member.id,
    name: memberNameById(arena, member.id),
    seat: member.seat,
    hp: ally?.hp ?? member.hp,
    maxHp: ally?.maxHp ?? maxHp,
    alive: ally?.alive ?? member.alive,
    face: memberFaceUrl(memberDef(arena, member.id)),
    classKind: memberDef(arena, member.id)?.classKind ?? 'swordsman',
  };
}

// The mark a party carries now: how it ended, or the last floor it cleared while it keeps going.
export function watchMark(dive: GuildDive): WatchMarkModel | null {
  if (dive.end === 'wipe') return { text: t('watch.wipe'), tone: 'wipe' };
  if (dive.end === 'clear') return { text: t('watch.clear'), tone: 'clear' };
  if (dive.end === 'return') return { text: t('watch.retreat'), tone: 'retreat' };
  if (dive.depth > 0) return { text: t('watch.floorBreak', { n: dive.depth }), tone: 'break' };
  return null;
}

// Draw the watch screen: one card for every party the page is running, in the batch's order.
export function renderWatch(arena: GuildProgress, entries: readonly GuildPlayback[]): void {
  const box = $('glWatch');
  box.replaceChildren();
  stages.clear();
  if (entries.length === 0) return;
  const list = document.createElement('div');
  list.className = 'watch-list';
  list.dataset.count = String(Math.min(entries.length, 3));
  entries.forEach((entry, index) => {
    const model = watchPartyModel(arena, entry, index, entry.session.run ?? entry.session.lastRun);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'gl-panel watch-card';
    card.dataset.watchParty = entry.partyId;
    card.dataset.watchIndex = String(index);
    if (model.mark) card.dataset.tone = model.mark.tone;
    const head = document.createElement('div');
    head.className = 'watch-card-head';
    const name = document.createElement('span');
    name.className = 'watch-party';
    name.textContent = model.name;
    const place = document.createElement('span');
    place.className = 'watch-place';
    place.textContent = model.place;
    head.append(name, place);
    const mark = document.createElement('span');
    mark.className = `gl-chip watch-mark${model.mark ? ` tone-${model.mark.tone}` : ''}`;
    mark.textContent = model.mark?.text ?? '';
    mark.hidden = model.mark === null;
    head.append(mark);
    const stage = document.createElement('div');
    stage.className = 'watch-stage';
    const hp = document.createElement('div');
    hp.className = 'watch-hp-list';
    card.append(head, stage, hp);
    list.append(card);
    const mini = new MiniStage(stage);
    stages.set(entry.partyId, mini);
    for (const member of model.members) hp.append(watchHpRow(member));
    const run = entry.session.run ?? entry.session.lastRun;
    if (run) mini.draw(run, model.dungeon);
  });
  box.append(list);
}

// A member's thin HP band on a watch card, with its face, seat and the current number.
function watchHpRow(member: WatchMemberModel): HTMLElement {
  const row = document.createElement('div');
  row.className = 'watch-hp';
  row.dataset.member = member.id;
  if (!member.alive) row.classList.add('downed');
  row.append(faceImage({ src: member.face ?? emblemImage(member.classKind), className: 'seat-emblem watch-hp-face' }));
  const seat = document.createElement('span');
  seat.className = 'watch-hp-seat';
  seat.textContent = String(member.seat);
  const name = document.createElement('span');
  name.className = 'watch-hp-name';
  name.textContent = member.name;
  const bar = document.createElement('div');
  bar.className = 'gl-bar gl-bar-hp watch-hp-bar';
  const fill = document.createElement('span');
  fill.style.width = `${hpWidth(member)}%`;
  bar.append(fill);
  const value = document.createElement('span');
  value.className = 'watch-hp-value';
  value.textContent = String(member.hp);
  row.append(seat, name, bar, value);
  return row;
}

// The party's battle moved: draw its stage and its members' bands again.
export function paintWatchRun(arena: GuildProgress, entry: GuildPlayback, run: BattleRun): void {
  const card = document.querySelector<HTMLElement>(`#glWatch [data-watch-party="${entry.partyId}"]`);
  if (!card) return;
  stages.get(entry.partyId)?.draw(run, entry.dive.dungeon);
  const model = watchPartyModel(arena, entry, Number(card.dataset.watchIndex) || 0, run);
  for (const member of model.members) {
    const row = card.querySelector<HTMLElement>(`.watch-hp[data-member="${member.id}"]`);
    if (!row) continue;
    const fill = row.querySelector<HTMLElement>('.watch-hp-bar > span');
    if (fill) fill.style.width = `${hpWidth(member)}%`;
    const value = row.querySelector<HTMLElement>('.watch-hp-value');
    if (value) value.textContent = String(member.hp);
    row.classList.toggle('downed', !member.alive);
  }
  const place = card.querySelector<HTMLElement>('.watch-place');
  if (place) place.textContent = model.place;
}

// The party's floor is over: its mark and the card's tone follow its dive.
export function paintWatchMark(entry: GuildPlayback): void {
  const card = document.querySelector<HTMLElement>(`#glWatch [data-watch-party="${entry.partyId}"]`);
  if (!card) return;
  const mark = watchMark(entry.dive);
  const chip = card.querySelector<HTMLElement>('.watch-mark');
  if (chip) {
    chip.textContent = mark?.text ?? '';
    chip.hidden = mark === null;
    chip.className = `gl-chip watch-mark${mark ? ` tone-${mark.tone}` : ''}`;
  }
  if (mark) card.dataset.tone = mark.tone;
  else delete card.dataset.tone;
}

function hpWidth(member: WatchMemberModel): number {
  if (member.maxHp <= 0) return 0;
  return Math.max(0, Math.min(1, member.hp / member.maxHp)) * 100;
}

// The page leaves the watch screen: its cards and small stages go with it.
export function clearWatch(): void {
  for (const stage of stages.values()) stage.clear();
  stages.clear();
  $('glWatch').replaceChildren();
}
