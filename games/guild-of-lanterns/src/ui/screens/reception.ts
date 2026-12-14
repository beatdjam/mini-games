// The reception tab: the receptionist's picture on the left, the scouts the desk offers and the rescue requests on the
// right. The choices are pure models; the draw functions below make the DOM from them. Everything here is provisional
// (仮).
import { el, t } from '@engine/core/index.ts';
import type { GrowthKind } from '../../data/growth.ts';
import type { ClassKind, DungeonId } from '../../data/types.ts';
import { hireScout, requestRescue, rescueRequests, rosterFull, type GuildProgress } from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The receptionist's picture is optional: the desk keeps an empty frame until the file is put in place. Everything
// here is provisional (仮).
const receptionistPictures = import.meta.glob('../../../assets/ui/receptionist.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const RECEPTIONIST_URL = receptionistPictures['../../../assets/ui/receptionist.png'] ?? null;

export interface ReceptionScoutModel {
  id: string;
  name: string;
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
}

// The desk's choices: the scouts' price and whether the guild can take one, and each stranded group's price.
export function receptionModel(arena: GuildProgress): ReceptionModel {
  const full = rosterFull(arena);
  return {
    scouts: arena.scouts.map(candidate => ({
      id: candidate.id,
      name: t(candidate.name),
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
  };
}

export function renderReception(): void {
  paintReceptionist();
  const model = receptionModel(guildArena());
  const scouts = $('glReceptionScouts');
  scouts.replaceChildren();
  for (const scout of model.scouts) scouts.append(scoutCard(scout));
  $('glReceptionScoutSection').hidden = model.scouts.length === 0;
  const rescues = $('glReceptionRescues');
  rescues.replaceChildren();
  for (const request of model.requests) rescues.append(rescueCard(request));
  $('glReceptionRescueSection').hidden = model.requests.length === 0;
}

// The left frame: the picture when the file is there, and nothing but the frame when it is not.
function paintReceptionist(): void {
  const frame = $('glReceptionist');
  frame.replaceChildren();
  if (!RECEPTIONIST_URL) return;
  frame.append(faceImage({ className: 'receptionist-art', src: RECEPTIONIST_URL }));
}

// One scout: the class emblem in place of a face, the name, the class, the level, the growth cap and pace, the price,
// and the hire button. A guild that cannot pay or a full roster leaves the button unpressable.
function scoutCard(scout: ReceptionScoutModel): HTMLElement {
  const item = document.createElement('article');
  item.className = 'reception-scout gl-panel';
  item.dataset.scout = scout.id;
  const emblem = faceImage({
    className: 'reception-scout-emblem',
    src: emblemImage(scout.classKind),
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

// Pay for a rescue request: the group comes home downed, then the desk and the purse are drawn again.
export function requestReceptionRescue(dungeon: DungeonId, floor: number, refresh: () => void): void {
  const arena = guildArena();
  if (requestRescue(arena, dungeon, floor).length === 0) return;
  writeGuildProgress(arena);
  refresh();
}
