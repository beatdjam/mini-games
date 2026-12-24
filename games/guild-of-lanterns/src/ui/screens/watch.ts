// The watch screen: every party's small battle in one frame, each with its name, dungeon, floor and foes left, its
// members' small cards with face, name, HP and MP or spirit, and the mark of what it just did. A press opens one party's
// own fight screen. The stage's drawing is in ui/fight/miniStage.ts; this file makes the cards and keeps them up to date.
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import type { ActionKind } from '../../data/gambits.ts';
import type { ClassKind, DungeonId } from '../../data/types.ts';
import type { GuildDive, GuildDiveMember } from '../../logic/dive.ts';
import { diveCarryAmount } from '../../logic/guild/carry.ts';
import { guildDiveMaxes, type DiveMax } from '../../logic/guildDive.ts';
import { memberDef, type GuildProgress } from '../../logic/arena.ts';
import type { BattleEvent, BattleRun } from '../../logic/battle.ts';
import { memberFaceUrl, memberNameById } from '../members.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import type { GuildPlayback } from '../app/runtime.ts';
import { MiniStage } from '../fight/miniStage.ts';
import { actionLabel, type RuleTextInput } from '../build/ruleModel.ts';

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
  mp: number;
  maxMp: number;
  spirit: number;
  maxSpirit: number;
  alive: boolean;
  face: string | null;
  classKind: ClassKind;
  acting: boolean;
  action: string;
}

export interface WatchPartyModel {
  partyId: string;
  name: string;
  dungeonName: string;
  floor: string;
  enemiesLeft: number;
  carry: number;
  carryCapacity: number;
  mark: WatchMarkModel | null;
  members: WatchMemberModel[];
  dungeon: DungeonId;
}

const stages = new Map<string, MiniStage>();

// What one party's card says: its place in the batch, where it is, what it just did and its members' state.
export function watchPartyModel(
  arena: GuildProgress,
  entry: GuildPlayback,
  index: number,
  run: BattleRun | null = null,
): WatchPartyModel {
  const dive = entry.dive;
  const maxes = guildDiveMaxes(arena, dive);
  const floors = DUNGEONS[dive.dungeon].floors;
  const floorIndex = Math.min(dive.floorIndex, floors.length - 1);
  const enemies = run
    ? run.enemies.filter(enemy => enemy.alive).length
    : ENCOUNTERS[floors[floorIndex]!].enemies.length;
  return {
    partyId: entry.partyId,
    name: t('guild.divePartyName', { n: index + 1 }),
    dungeonName: t(`dungeon.${dive.dungeon}`),
    floor: t('watch.floor', { floor: floorIndex + 1, total: floors.length }),
    enemiesLeft: enemies,
    carry: diveCarryAmount(dive),
    carryCapacity: DIVE_TUNE.carryCapacity,
    mark: watchMark(dive),
    members: dive.members.map((member, at) => watchMember(arena, entry, dive, member, maxes[at], run?.allies[at], at)),
    dungeon: dive.dungeon,
  };
}

function watchMember(
  arena: GuildProgress,
  entry: GuildPlayback,
  dive: GuildDive,
  member: GuildDiveMember,
  max: DiveMax | undefined,
  ally: BattleRun['allies'][number] | undefined,
  index: number,
): WatchMemberModel {
  const acting = entry.session.memberActing(index);
  const event = acting ? entry.session.actingEvent(index) : null;
  return {
    id: member.id,
    name: memberNameById(arena, member.id),
    seat: member.seat,
    hp: ally?.hp ?? member.hp,
    maxHp: ally?.maxHp ?? max?.hp ?? 1,
    mp: ally?.mp ?? member.mp,
    maxMp: ally?.maxMp ?? max?.mp ?? 0,
    spirit: ally?.spirit ?? member.spirit,
    maxSpirit: ally?.maxSpirit ?? max?.spirit ?? 0,
    alive: ally?.alive ?? member.alive,
    face: memberFaceUrl(memberDef(arena, member.id)),
    classKind: memberDef(arena, member.id)?.classKind ?? 'swordsman',
    acting: event !== null,
    action: event ? watchActionText(dive, member.id, event) : '',
  };
}

// The words a fight card's rule chip carries: the numbered rule that held and its action, or the fixed last row's
// action. The watch card's acting mark shows the same short words.
function watchActionText(dive: GuildDive, memberId: string, event: BattleEvent): string {
  const text = watchRuleText(dive);
  if (event.fallback || event.rule === null) {
    return `${t('builder.ruleOther')} ${actionLabel(event.action as ActionKind, text)}`;
  }
  const rule = dive.rules[memberId]?.[event.rule];
  const action = rule ? rule.then : (event.action as ActionKind);
  return `${event.rule + 1} ${actionLabel(action, text)}`;
}

function watchRuleText(dive: GuildDive): RuleTextInput {
  const floors = DUNGEONS[dive.dungeon].floors;
  const floor = Math.max(0, Math.min(dive.floorIndex, floors.length - 1));
  return {
    opponents: ENCOUNTERS[floors[floor]!].enemies,
    conditionFresh: () => false,
    actionFresh: () => false,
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
    const dungeon = document.createElement('span');
    dungeon.className = 'watch-dungeon';
    dungeon.textContent = model.dungeonName;
    const floor = document.createElement('span');
    floor.className = 'watch-place';
    floor.textContent = model.floor;
    const enemies = document.createElement('span');
    enemies.className = 'watch-enemies';
    enemies.textContent = t('watch.enemies', { n: model.enemiesLeft });
    const carry = document.createElement('span');
    carry.className = 'watch-carry';
    carry.textContent = t('dive.carry', { n: model.carry, max: model.carryCapacity });
    head.append(name, dungeon, floor, enemies, carry);
    const mark = document.createElement('span');
    mark.className = `gl-chip watch-mark${model.mark ? ` tone-${model.mark.tone}` : ''}`;
    mark.textContent = model.mark?.text ?? '';
    mark.hidden = model.mark === null;
    head.append(mark);
    const stage = document.createElement('div');
    stage.className = 'watch-stage';
    const members = document.createElement('div');
    members.className = 'watch-members';
    card.append(head, stage, members);
    list.append(card);
    const mini = new MiniStage(stage);
    stages.set(entry.partyId, mini);
    for (const member of model.members) members.append(watchMemberCard(member));
    const run = entry.session.run ?? entry.session.lastRun;
    if (run) mini.draw(run, model.dungeon);
  });
  box.append(list);
}

// A member's small card under the watch stage: face, name, HP band and number, and MP or spirit band. An acting
// member lights its frame and shows the action's short words above the card.
function watchMemberCard(member: WatchMemberModel): HTMLElement {
  const slot = document.createElement('div');
  slot.className = 'watch-member-slot';
  const action = document.createElement('span');
  action.className = 'watch-member-action';
  action.textContent = member.acting ? member.action : '';
  action.hidden = !member.acting;
  const tile = document.createElement('div');
  tile.className = 'watch-member';
  tile.dataset.member = member.id;
  if (!member.alive) tile.classList.add('downed');
  if (member.acting) {
    tile.classList.add('acting');
    tile.dataset.acting = 'true';
  }
  tile.append(
    faceImage({ src: member.face ?? emblemImage(member.classKind), className: 'seat-emblem watch-member-face' }),
  );
  const body = document.createElement('div');
  body.className = 'watch-member-body';
  const name = document.createElement('span');
  name.className = 'watch-member-name';
  name.textContent = member.name;
  const hp = document.createElement('div');
  hp.className = 'watch-member-hp';
  const hpBar = document.createElement('div');
  hpBar.className = 'gl-bar gl-bar-hp watch-member-bar';
  hpBar.dataset.bar = 'hp';
  const hpFill = document.createElement('span');
  hpFill.style.width = `${hpWidth(member)}%`;
  hpBar.append(hpFill);
  const hpValue = document.createElement('span');
  hpValue.className = 'watch-member-hp-value';
  hpValue.textContent = String(member.hp);
  hp.append(hpBar, hpValue);
  body.append(name, hp);
  const kind = member.maxMp > 0 ? 'mp' : member.maxSpirit > 0 ? 'spirit' : null;
  if (kind) {
    const res = document.createElement('div');
    res.className = `gl-bar watch-member-bar watch-member-res ${kind}`;
    res.dataset.bar = kind;
    const fill = document.createElement('span');
    fill.style.width = `${resWidth(member)}%`;
    res.append(fill);
    body.append(res);
  }
  tile.append(body);
  slot.append(action, tile);
  return slot;
}

// The party's battle moved: draw its stage, its floor and foes, and its members' cards again.
export function paintWatchRun(arena: GuildProgress, entry: GuildPlayback, run: BattleRun): void {
  const card = document.querySelector<HTMLElement>(`#glWatch [data-watch-party="${entry.partyId}"]`);
  if (!card) return;
  stages.get(entry.partyId)?.draw(run, entry.dive.dungeon);
  const model = watchPartyModel(arena, entry, Number(card.dataset.watchIndex) || 0, run);
  for (const member of model.members) {
    const tile = card.querySelector<HTMLElement>(`.watch-member[data-member="${member.id}"]`);
    if (!tile) continue;
    const hpFill = tile.querySelector<HTMLElement>('.watch-member-bar[data-bar="hp"] > span');
    if (hpFill) hpFill.style.width = `${hpWidth(member)}%`;
    const hpValue = tile.querySelector<HTMLElement>('.watch-member-hp-value');
    if (hpValue) hpValue.textContent = String(member.hp);
    const resFill = tile.querySelector<HTMLElement>('.watch-member-res > span');
    if (resFill) resFill.style.width = `${resWidth(member)}%`;
    tile.classList.toggle('downed', !member.alive);
    tile.classList.toggle('acting', member.acting);
    if (member.acting) tile.dataset.acting = 'true';
    else delete tile.dataset.acting;
    const action = tile.closest('.watch-member-slot')?.querySelector<HTMLElement>('.watch-member-action');
    if (action) {
      action.textContent = member.acting ? member.action : '';
      action.hidden = !member.acting;
    }
  }
  const place = card.querySelector<HTMLElement>('.watch-place');
  if (place) place.textContent = model.floor;
  const enemies = card.querySelector<HTMLElement>('.watch-enemies');
  if (enemies) enemies.textContent = t('watch.enemies', { n: model.enemiesLeft });
  const carry = card.querySelector<HTMLElement>('.watch-carry');
  if (carry) carry.textContent = t('dive.carry', { n: model.carry, max: model.carryCapacity });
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
  const carry = card.querySelector<HTMLElement>('.watch-carry');
  if (carry) {
    carry.textContent = t('dive.carry', {
      n: diveCarryAmount(entry.dive),
      max: DIVE_TUNE.carryCapacity,
    });
  }
}

function hpWidth(member: WatchMemberModel): number {
  if (member.maxHp <= 0) return 0;
  return Math.max(0, Math.min(1, member.hp / member.maxHp)) * 100;
}

function resWidth(member: WatchMemberModel): number {
  if (member.maxMp > 0) return Math.max(0, Math.min(1, member.mp / member.maxMp)) * 100;
  if (member.maxSpirit > 0) return Math.max(0, Math.min(1, member.spirit / member.maxSpirit)) * 100;
  return 0;
}

// The page leaves the watch screen: its cards and small stages go with it.
export function clearWatch(): void {
  for (const stage of stages.values()) stage.clear();
  stages.clear();
  $('glWatch').replaceChildren();
}
