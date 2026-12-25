// The reception tab: the receptionist's picture on the left, the scouts the desk offers and the rescue requests on the
// right. The choices are pure models; the draw functions below make the DOM from them. Everything here is provisional
// (仮).
import { el, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import type { ActionKind } from '../../data/gambits.ts';
import type { GrowthKind, MemberAptitude } from '../../data/growth.ts';
import type { ClassKind, DungeonId } from '../../data/types.ts';
import {
  canHireScout,
  guildParts,
  hireScout,
  memberActions,
  memberDef,
  memberGrowth,
  memberLevel,
  memberRank,
  readyMemberIds,
  requestRescue,
  rescueRequests,
  rosterFull,
  scoutCost,
  type GuildProgress,
} from '../../logic/arena.ts';
import { scoutMember, type ScoutCandidate } from '../../logic/guild/scout.ts';
import type { RescueOutcome } from '../../logic/dive.ts';
import { memberStats } from '../../logic/memberStats.ts';
import { guildLevelCap } from '../../logic/growth.ts';
import { masteryRankCap } from '../../logic/mastery.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { memberNameById, portraitUrl } from '../members.ts';
import { skillActions } from '../parts/chips.ts';
import { paintReceptionist } from '../parts/receptionist.ts';
import {
  freeScoutNote,
  freeScoutNoteNode,
  reasonNode,
  scoutLack,
  shortageDungeonLink,
  shortageReason,
  type ReasonLink,
} from '../reasons.ts';
import {
  aptitudeMarkModels,
  openRosterDetail,
  rosterDetailElement,
  type AptitudeMarkModel,
  type RosterRenderOptions,
} from './roster.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export type ScoutStatKey = 'hp' | 'atk' | 'def' | 'speed';
const SCOUT_STAT_KEYS: readonly ScoutStatKey[] = ['hp', 'atk', 'def', 'speed'];

// The skill chips a scout card shows on its one line; the rest fold into one more count.
const SCOUT_SKILL_LIMIT = 2;

export interface ReceptionScoutStatModel {
  key: ScoutStatKey;
  label: string;
  value: number;
  better: boolean;
}

export interface ReceptionScoutSkillModel {
  action: ActionKind;
  name: string;
}

export interface ReceptionScoutModel {
  id: string;
  name: string;
  face: string | null;
  classKind: ClassKind;
  level: number;
  growthCap: number;
  growthKind: GrowthKind;
  aptitude: AptitudeMarkModel[];
  growthCapBelowGuild: boolean;
  price: number; // 0 for the scout who joins for free
  freeNote: string | null; // why the scout is free
  stats: ReceptionScoutStatModel[];
  skills: ReceptionScoutSkillModel[];
  hireable: boolean;
  hireReason: string | null;
  isNew: boolean;
}

export interface ReceptionRescueModel {
  dungeon: DungeonId;
  floor: number;
  members: number;
  cost: number;
  payable: boolean;
  reason: string | null;
  canGoSelf: boolean;
  selfReason: string | null;
}

export interface ReceptionModel {
  scouts: ReceptionScoutModel[];
  requests: ReceptionRescueModel[];
  lastRescue: RescueOutcome | null;
}

// The last rescue the desk paid for, while the page stays open, so its row can name who came home safe and downed.
let lastRescue: RescueOutcome | null = null;

// The desk's choices: the scouts' price and whether the guild can take one, and each stranded group's price.
export function receptionModel(arena: GuildProgress): ReceptionModel {
  const guildCap = guildLevelCap(arena.conquered.length);
  const maxStats = classMaxStats(arena);
  const seen = new Set(arena.seenScouts);
  const canGoSelf = readyMemberIds(arena).length > 0;
  return {
    scouts: arena.scouts.map(candidate => ({
      id: candidate.id,
      name: t(candidate.name),
      face: portraitUrl(candidate.face, candidate.faceColor),
      classKind: candidate.classKind,
      level: candidate.level,
      growthCap: candidate.growthCap,
      growthKind: candidate.growthKind,
      aptitude: aptitudeMarkModels(candidate.aptitude),
      growthCapBelowGuild: candidate.growthCap < guildCap,
      price: scoutCost(arena, candidate),
      freeNote: freeScoutNote(arena, candidate),
      stats: scoutStats(arena, candidate, maxStats),
      skills: scoutSkills(arena, candidate),
      hireable: canHireScout(arena, candidate),
      hireReason: shortageReason(scoutLack(arena, candidate)),
      isNew: !seen.has(candidate.id),
    })),
    requests: rescueRequests(arena).map(request => ({
      dungeon: request.dungeon,
      floor: request.floor,
      members: request.members.length,
      cost: request.cost,
      payable: arena.money >= request.cost,
      reason: shortageReason({ money: { have: arena.money, need: request.cost } }),
      canGoSelf,
      selfReason: canGoSelf ? null : t('reason.noRescueMembers'),
    })),
    lastRescue,
  };
}

type StatValues = Record<ScoutStatKey, number>;

function statValues(
  classKind: ClassKind,
  level: number,
  rank: number,
  growth: GrowthKind,
  aptitude?: Partial<MemberAptitude>,
): StatValues {
  const stats = memberStats(classKind, level, rank, undefined, growth, undefined, aptitude);
  return {
    hp: Math.round(stats.maxHp),
    atk: Math.round(stats.atk),
    def: Math.round(stats.def),
    speed: Math.round(stats.speed),
  };
}

// The highest value each class holds in the guild now, for marking a scout that beats it.
function classMaxStats(arena: GuildProgress): Map<ClassKind, StatValues> {
  const best = new Map<ClassKind, StatValues>();
  for (const id of arena.roster) {
    const member = memberDef(arena, id);
    if (!member) continue;
    const values = statValues(
      member.classKind,
      memberLevel(arena, id),
      memberRank(arena, id),
      memberGrowth(arena, id),
      member.aptitude,
    );
    const held = best.get(member.classKind);
    if (!held) {
      best.set(member.classKind, values);
      continue;
    }
    for (const key of SCOUT_STAT_KEYS) held[key] = Math.max(held[key], values[key]);
  }
  return best;
}

// The scout's values at its own level and pace, with the ones above the guild's best of its class marked.
function scoutStats(
  arena: GuildProgress,
  candidate: ScoutCandidate,
  maxStats: ReadonlyMap<ClassKind, StatValues>,
): ReceptionScoutStatModel[] {
  const values = statValues(
    candidate.classKind,
    candidate.level,
    masteryRankCap(arena.conquered.length),
    candidate.growthKind,
    candidate.aptitude,
  );
  const best = maxStats.get(candidate.classKind);
  return SCOUT_STAT_KEYS.map(key => ({
    key,
    label: t(`guild.stat.${key}`),
    value: values[key],
    better: best !== undefined && values[key] > best[key],
  }));
}

// The skills a candidate carries at the guild's current mastery rank, as the chips on its card and its detail name them.
function scoutSkills(arena: GuildProgress, candidate: ScoutCandidate): ReceptionScoutSkillModel[] {
  const member = scoutMember(candidate);
  const rank = masteryRankCap(arena.conquered.length);
  return skillActions(memberActions(guildParts(arena), member, rank)).map(action => ({
    action,
    name: t(`action.${action}`),
  }));
}

export function renderReception(options: RosterRenderOptions = { opponentCount: 0 }): void {
  const arena = guildArena();
  paintReceptionist($('glReceptionist'));
  const model = receptionModel(arena);
  const scouts = $('glReceptionScouts');
  scouts.replaceChildren();
  const full = rosterFull(arena);
  model.scouts.forEach((scout, at) => {
    scouts.append(scoutCard(scout, full, shortageDungeonLink(arena, scoutLack(arena, arena.scouts[at]!))));
  });
  $('glReceptionScoutSection').hidden = model.scouts.length === 0;
  const rescues = $('glReceptionRescues');
  rescues.replaceChildren();
  for (const request of model.requests) {
    const link = shortageDungeonLink(arena, { money: { have: arena.money, need: request.cost } });
    rescues.append(rescueCard(request, link));
  }
  if (model.lastRescue) {
    if (model.lastRescue.safe.length > 0) {
      rescues.append(rescueResult(t('guild.rescueSafe', { names: rescueNames(model.lastRescue.safe) })));
    }
    if (model.lastRescue.downed.length > 0) {
      rescues.append(rescueResult(t('guild.rescueDown', { names: rescueNames(model.lastRescue.downed) })));
    }
  }
  $('glReceptionRescueSection').hidden = model.requests.length === 0 && model.lastRescue === null;
  const panel = $('glReception');
  panel.querySelector('.roster-detail')?.remove();
  const detail = rosterDetailElement(options.opponentCount);
  if (detail) panel.append(detail);
}

function rescueNames(ids: readonly string[]): string {
  return ids.map(id => memberNameById(guildArena(), id)).join(t('list.sep'));
}

// The line under the requests that names the members the last rescue brought home.
function rescueResult(text: string): HTMLElement {
  const line = document.createElement('p');
  line.className = 'reception-rescue-result';
  line.textContent = text;
  return line;
}

// One scout: its drawn portrait when the picture is in place and the class emblem otherwise, then the name, the class,
// the level, the growth cap and pace, the price, and the hire button. A guild that cannot pay or a full roster leaves the
// button unpressable.
function scoutCard(scout: ReceptionScoutModel, rosterIsFull: boolean, dungeonLink: ReasonLink | null): HTMLElement {
  const item = document.createElement('article');
  item.className = 'reception-scout gl-panel';
  item.dataset.scout = scout.id;
  const emblem = document.createElement('button');
  emblem.type = 'button';
  emblem.className = 'reception-scout-open reception-scout-open-face';
  emblem.dataset.scoutOpen = scout.id;
  emblem.setAttribute('aria-label', scout.name);
  emblem.append(
    faceImage({
      className: 'reception-scout-emblem',
      src: scout.face ?? emblemImage(scout.classKind),
      alt: scout.name,
    }),
  );
  const body = document.createElement('div');
  body.className = 'reception-scout-body';
  const head = document.createElement('div');
  head.className = 'reception-scout-head';
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'reception-scout-name';
  name.dataset.scoutOpen = scout.id;
  name.textContent = scout.name;
  head.append(name);
  if (scout.isNew) {
    const fresh = document.createElement('span');
    fresh.className = 'reception-scout-new gl-new';
    fresh.textContent = t('builder.new');
    head.append(fresh);
  }
  const meta = document.createElement('span');
  meta.className = 'reception-scout-meta';
  meta.textContent = t(`class.${scout.classKind}`);
  const tags = document.createElement('div');
  tags.className = 'reception-scout-tags';
  const level = document.createElement('span');
  level.className = 'reception-scout-level';
  level.textContent = t('guild.memberLevel', { n: scout.level });
  tags.append(level);
  if (scout.growthKind !== 'normal') {
    const growth = document.createElement('span');
    growth.className = 'reception-scout-growth';
    growth.textContent = t(`growth.${scout.growthKind}`);
    tags.append(growth);
  }
  const aptitude = document.createElement('div');
  aptitude.className = 'reception-scout-aptitude';
  for (const mark of scout.aptitude) {
    const node = document.createElement('span');
    node.className = `aptitude-mark reception-scout-aptitude-mark ${mark.direction}`;
    node.dataset.aptitudeStat = mark.stat;
    node.textContent = mark.text;
    node.title = mark.hint;
    aptitude.append(node);
  }
  const cap = document.createElement('span');
  cap.className = 'reception-scout-cap';
  if (scout.growthCapBelowGuild) cap.classList.add('below-guild-cap');
  cap.textContent = t('guild.levelCap', { n: scout.growthCap });
  aptitude.append(cap);
  const stats = document.createElement('div');
  stats.className = 'reception-scout-stats';
  for (const stat of scout.stats) {
    const cell = document.createElement('span');
    cell.className = 'reception-scout-stat';
    cell.dataset.stat = stat.key;
    if (stat.better) cell.classList.add('better');
    const label = document.createElement('span');
    label.className = 'reception-scout-stat-label';
    label.textContent = stat.label;
    const value = document.createElement('span');
    value.className = 'reception-scout-stat-value';
    value.textContent = String(stat.value);
    cell.append(label, value);
    stats.append(cell);
  }
  const skills = document.createElement('div');
  skills.className = 'reception-scout-skills';
  const shown = scout.skills.slice(0, SCOUT_SKILL_LIMIT);
  for (const skill of shown) {
    const chip = document.createElement('span');
    chip.className = 'skill-chip gl-chip reception-scout-skill';
    chip.dataset.skill = skill.action;
    chip.textContent = skill.name;
    skills.append(chip);
  }
  if (scout.skills.length > shown.length) {
    const more = document.createElement('span');
    more.className = 'reception-scout-skills-more';
    more.textContent = t('guild.scoutMoreSkills', { n: scout.skills.length - shown.length });
    skills.append(more);
  }
  const price = document.createElement('span');
  price.className = 'reception-scout-price';
  price.textContent = scout.price === 0 ? t('guild.scoutFree') : t('dive.money', { n: scout.price });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reception-scout-hire gl-btn';
  button.dataset.scoutHire = scout.id;
  button.textContent = t('guild.scoutHire');
  button.disabled = !scout.hireable;
  body.append(head, meta, tags, aptitude, stats, skills, price, button);
  if (scout.freeNote) body.append(freeScoutNoteNode(scout.freeNote));
  const links: ReasonLink[] = [];
  if (dungeonLink) links.push(dungeonLink);
  if (rosterIsFull) links.push({ kind: 'barracks' });
  const hireReason = reasonNode(scout.hireReason, links);
  if (hireReason) body.append(hireReason);
  item.append(emblem, body);
  return item;
}

// One rescue request: where the group fell, how many wait there, the price and the request button.
function rescueCard(request: ReceptionRescueModel, dungeonLink: ReasonLink | null): HTMLElement {
  const item = document.createElement('article');
  item.className = 'reception-rescue gl-panel';
  const place = document.createElement('span');
  place.className = 'reception-rescue-place';
  place.textContent = t('guild.rescuePlace', {
    floorText: dungeonFloorText(request.dungeon, request.floor),
  });
  const members = document.createElement('span');
  members.className = 'reception-rescue-members';
  members.textContent = t('guild.rescueMembers', { n: request.members });
  const price = document.createElement('span');
  price.className = 'reception-rescue-price';
  price.textContent = t('dive.money', { n: request.cost });
  const self = document.createElement('button');
  self.type = 'button';
  self.className = 'reception-rescue-self gl-btn';
  self.dataset.rescueSelf = '';
  self.dataset.dungeon = request.dungeon;
  self.dataset.floor = String(request.floor);
  self.textContent = t('guild.rescueSelfGo');
  self.disabled = !request.canGoSelf;
  const selfAction = document.createElement('div');
  selfAction.className = 'reception-rescue-action';
  selfAction.append(self);
  const selfReason = reasonNode(request.selfReason);
  if (selfReason) selfAction.append(selfReason);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reception-rescue-go gl-btn-main';
  button.dataset.rescueRequest = '';
  button.dataset.dungeon = request.dungeon;
  button.dataset.floor = String(request.floor);
  button.textContent = t('guild.rescueGo');
  button.disabled = !request.payable;
  const action = document.createElement('div');
  action.className = 'reception-rescue-action';
  action.append(button);
  const reason = reasonNode(request.reason, dungeonLink);
  if (reason) action.append(reason);
  const actions = document.createElement('div');
  actions.className = 'reception-rescue-actions';
  actions.append(selfAction, action);
  item.append(place, members, price, actions);
  return item;
}

// Hire a scout: the guild pays and the scout joins the roster, then the desk and the purse are drawn again with the
// hired member's detail open.
export function hireReceptionScout(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!hireScout(arena, id)) return;
  writeGuildProgress(arena);
  openRosterDetail(id);
  refresh();
}

// Open a scout's detail panel. A candidate the desk no longer offers opens nothing.
export function openScoutDetail(id: string): void {
  const arena = guildArena();
  if (!arena.scouts.some(candidate => candidate.id === id)) return;
  openRosterDetail(id);
}

// Pay for a rescue request: the group comes home safe or downed, then the desk and the purse are drawn again.
export function requestReceptionRescue(dungeon: DungeonId, floor: number, refresh: () => void): void {
  const arena = guildArena();
  const outcome = requestRescue(arena, dungeon, floor);
  if (outcome.rescued.length === 0) return;
  lastRescue = outcome;
  writeGuildProgress(arena);
  refresh();
}
