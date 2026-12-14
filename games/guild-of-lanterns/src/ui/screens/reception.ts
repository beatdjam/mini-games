// The reception tab: the receptionist's picture on the left, the scouts the desk offers and the rescue requests on the
// right. The choices are pure models; the draw functions below make the DOM from them. Everything here is provisional
// (仮).
import { el, t } from '@engine/core/index.ts';
import type { GrowthKind } from '../../data/growth.ts';
import type { ClassKind, DungeonId } from '../../data/types.ts';
import { hireScout, requestRescue, rescueRequests, rosterFull, type GuildProgress } from '../../logic/arena.ts';
import type { RescueOutcome } from '../../logic/dive.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { portraitUrl } from '../members.ts';
import { paintReceptionist } from '../parts/receptionist.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface ReceptionScoutModel {
  id: string;
  name: string;
  face: string | null;
  classKind: ClassKind;
  level: number;
  growthCap: number;
  growthKind: GrowthKind;
  price: number;
  hireable: boolean;
}

export interface ReceptionRescueModel {
  dungeon: DungeonId;
  floor: number;
  members: number;
  cost: number;
  payable: boolean;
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
  const full = rosterFull(arena);
  return {
    scouts: arena.scouts.map(candidate => ({
      id: candidate.id,
      name: t(candidate.name),
      face: portraitUrl(candidate.face),
      classKind: candidate.classKind,
      level: candidate.level,
      growthCap: candidate.growthCap,
      growthKind: candidate.growthKind,
      price: candidate.price,
      hireable: !full && arena.money >= candidate.price,
    })),
    requests: rescueRequests(arena).map(request => ({
      dungeon: request.dungeon,
      floor: request.floor,
      members: request.members.length,
      cost: request.cost,
      payable: arena.money >= request.cost,
    })),
    lastRescue,
  };
}

export function renderReception(): void {
  paintReceptionist($('glReceptionist'));
  const model = receptionModel(guildArena());
  const scouts = $('glReceptionScouts');
  scouts.replaceChildren();
  for (const scout of model.scouts) scouts.append(scoutCard(scout));
  $('glReceptionScoutSection').hidden = model.scouts.length === 0;
  const rescues = $('glReceptionRescues');
  rescues.replaceChildren();
  for (const request of model.requests) rescues.append(rescueCard(request));
  if (model.lastRescue) {
    if (model.lastRescue.safe.length > 0) {
      rescues.append(rescueResult(t('guild.rescueSafe', { names: rescueNames(model.lastRescue.safe) })));
    }
    if (model.lastRescue.downed.length > 0) {
      rescues.append(rescueResult(t('guild.rescueDown', { names: rescueNames(model.lastRescue.downed) })));
    }
  }
  $('glReceptionRescueSection').hidden = model.requests.length === 0 && model.lastRescue === null;
}

function rescueNames(ids: readonly string[]): string {
  return ids.map(id => t(`member.${id}`)).join(t('list.sep'));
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
function scoutCard(scout: ReceptionScoutModel): HTMLElement {
  const item = document.createElement('article');
  item.className = 'reception-scout gl-panel';
  item.dataset.scout = scout.id;
  const emblem = faceImage({
    className: 'reception-scout-emblem',
    src: scout.face ?? emblemImage(scout.classKind),
    alt: scout.name,
  });
  const body = document.createElement('div');
  body.className = 'reception-scout-body';
  const name = document.createElement('span');
  name.className = 'reception-scout-name';
  name.textContent = scout.name;
  const meta = document.createElement('span');
  meta.className = 'reception-scout-meta';
  meta.textContent = t(`class.${scout.classKind}`);
  const tags = document.createElement('div');
  tags.className = 'reception-scout-tags';
  const level = document.createElement('span');
  level.className = 'reception-scout-level';
  level.textContent = t('guild.memberLevel', { n: scout.level });
  const cap = document.createElement('span');
  cap.className = 'reception-scout-cap';
  cap.textContent = t('guild.levelCap', { n: scout.growthCap });
  tags.append(level, cap);
  if (scout.growthKind !== 'normal') {
    const growth = document.createElement('span');
    growth.className = 'reception-scout-growth';
    growth.textContent = t(`growth.${scout.growthKind}`);
    tags.append(growth);
  }
  const price = document.createElement('span');
  price.className = 'reception-scout-price';
  price.textContent = t('dive.money', { n: scout.price });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reception-scout-hire gl-btn';
  button.dataset.scoutHire = scout.id;
  button.textContent = t('guild.scoutHire');
  button.disabled = !scout.hireable;
  body.append(name, meta, tags, price, button);
  item.append(emblem, body);
  return item;
}

// One rescue request: where the group fell, how many wait there, the price and the request button.
function rescueCard(request: ReceptionRescueModel): HTMLElement {
  const item = document.createElement('article');
  item.className = 'reception-rescue gl-panel';
  const place = document.createElement('span');
  place.className = 'reception-rescue-place';
  place.textContent = t('guild.rescuePlace', {
    dungeon: t(`dungeon.${request.dungeon}`),
    floor: request.floor,
  });
  const members = document.createElement('span');
  members.className = 'reception-rescue-members';
  members.textContent = t('guild.rescueMembers', { n: request.members });
  const price = document.createElement('span');
  price.className = 'reception-rescue-price';
  price.textContent = t('dive.money', { n: request.cost });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reception-rescue-go gl-btn-main';
  button.dataset.rescueRequest = '';
  button.dataset.dungeon = request.dungeon;
  button.dataset.floor = String(request.floor);
  button.textContent = t('guild.rescueGo');
  button.disabled = !request.payable;
  item.append(place, members, price, button);
  return item;
}

// Hire a scout: the guild pays and the scout joins the roster, then the desk and the purse are drawn again.
export function hireReceptionScout(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!hireScout(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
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
