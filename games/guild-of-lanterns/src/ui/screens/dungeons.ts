// The guild's dungeons tab: the parties it remembers, then the dungeon cards and the dives and stranded groups below
// them. The cards are pure models; the draw functions below make the DOM from it.
import { el, t } from '@engine/core/index.ts';
import { DUNGEONS, DUNGEON_IDS } from '../../data/dungeons.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import { seatRow } from '../../data/roster.ts';
import type { ClassKind, DungeonId, EnemyKind, Seat } from '../../data/types.ts';
import { BATTLE_DUNGEON_BACKDROPS } from '../../data/view.ts';
import {
  divePartyDeparture,
  dungeonOpen,
  dungeonRecordOf,
  dungeonWearOf,
  dungeonWearRewardPct,
  dungeonWearStage,
  memberDef,
  partyGroupCap,
  rescueRequests,
  type DungeonWearStage,
  type GuildProgress,
} from '../../logic/arena.ts';
import { guildDiveFloor } from '../../logic/guildDive.ts';
import { guildArena } from '../app/state.ts';
import { backdropSourceUrl } from '../fight/backdrop.ts';
import { memberFaceUrl, memberNameById } from '../members.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { foeSourceUrl } from '../monsters.ts';
import { dungeonFloorText } from '../floorName.ts';
import { emptyDivePartyReason, reasonNode } from '../reasons.ts';
import { formatRetreat } from './departure.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface DungeonCardModel {
  id: DungeonId;
  open: boolean;
  name: string;
  mark: string;
  floorText: string;
  recordLabel: string;
  wearShown: boolean;
  wearStage: DungeonWearStage;
  wearLabel: string;
  rewardLabel: string;
  foes: EnemyKind[];
  rescueFloor: number | null;
  rescueCost: number | null;
  lockedLine: string | null;
}

// The dungeon cards' choices: which dungeon is open, the floors and foes it brings, and the rescue ways in when a
// member waits inside.
export function dungeonCardsModel(arena: GuildProgress): DungeonCardModel[] {
  const wearShown = true;
  const requests = rescueRequests(arena);
  return DUNGEON_IDS.map(id => {
    const def = DUNGEONS[id];
    const open = dungeonOpen(arena, id);
    const wear = dungeonWearOf(arena.dungeonWear, id);
    const wearStage = dungeonWearStage(wear);
    const record = dungeonRecordOf(arena.dungeonRecords, id);
    const rescueFloor = deepestStrandedFloor(arena, id);
    const request =
      rescueFloor === null ? null : requests.find(item => item.dungeon === id && item.floor === rescueFloor);
    return {
      id,
      open,
      name: t(`dungeon.${id}`),
      mark: open ? t('guild.open') : t('guild.locked'),
      floorText: t('guild.dungeonFloors', { n: def.floors.length }),
      recordLabel: t('dungeon.recordLine', { floor: record.deepest, clears: record.clears }),
      wearShown,
      wearStage,
      wearLabel: t(`dungeon.wear.${wearStage}`),
      rewardLabel: t('dungeon.rewardPct', { pct: dungeonWearRewardPct(wear) }),
      foes: dungeonEnemyKinds(id),
      rescueFloor,
      rescueCost: request?.cost ?? null,
      lockedLine: open ? null : t('guild.dungeonLocked', { league: t(`league.${def.openLeague}`) }),
    };
  });
}

// The deepest floor a dungeon's stranded members wait on, or null when none of them are inside.
export function deepestStrandedFloor(arena: GuildProgress, id: DungeonId): number | null {
  let deepest: number | null = null;
  for (const entry of Object.values(arena.stranded)) {
    if (entry.dungeon !== id) continue;
    if (deepest === null || entry.floor > deepest) deepest = entry.floor;
  }
  return deepest;
}

// The enemy kinds a dungeon's floors bring, once each, in the order they first appear.
export function dungeonEnemyKinds(id: DungeonId): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const encounter of DUNGEONS[id].floors) {
    for (const spawn of ENCOUNTERS[encounter].enemies) {
      if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
    }
  }
  return kinds;
}

export interface DivePartyMemberModel {
  id: string;
  name: string;
  seat: Seat;
  row: string;
  face: string | null;
  classKind: ClassKind;
}

// One remembered party as the dungeon tab shows it: its destination, the members it sends in seat order, and the
// retreat rows it carries in words.
export interface DivePartyModel {
  id: string;
  name: string;
  count: string;
  dungeon: DungeonId;
  dungeonName: string;
  floors: string;
  art: string;
  members: DivePartyMemberModel[];
  retreats: string[];
  diveIndex: number | null;
  status: string | null;
  launchable: boolean;
  empty: boolean;
}

export function divePartyModels(arena: GuildProgress): DivePartyModel[] {
  return arena.diveParties.map((party, index) => {
    const departure = divePartyDeparture(arena, party);
    const members = party.members.filter(id => memberDef(arena, id) !== undefined);
    const diveIndex = arena.dives.findIndex(dive => dive.partyId === party.id);
    const dive = diveIndex >= 0 ? arena.dives[diveIndex] : undefined;
    return {
      id: party.id,
      name: t('guild.divePartyName', { n: index + 1 }),
      count: t('guild.divePartyCount', { n: members.length }),
      dungeon: party.destination as DungeonId,
      dungeonName: t(`dungeon.${party.destination}`),
      floors: t('guild.dungeonFloors', { n: DUNGEONS[party.destination as DungeonId].floors.length }),
      art: backdropSourceUrl(BATTLE_DUNGEON_BACKDROPS[party.destination as DungeonId]),
      members: members.map(id => ({
        id,
        name: memberNameById(arena, id),
        seat: party.seats[id] ?? 1,
        row: t(seatRow(party.seats[id] ?? 1) === 'front' ? 'row.front' : 'row.back'),
        face: memberFaceUrl(memberDef(arena, id)),
        classKind: memberDef(arena, id)?.classKind ?? 'swordsman',
      })),
      retreats: party.retreat.map(rule => formatRetreat(rule.when)),
      diveIndex: dive ? diveIndex : null,
      status: dive
        ? t('guild.diveDiving', { floorText: dungeonFloorText(party.destination as DungeonId, guildDiveFloor(dive)) })
        : null,
      launchable: departure.picks.length > 0,
      empty: members.length === 0,
    };
  });
}

// The dungeon the next added party starts on: an open dungeon no party has gone to, else the first open one.
export function nextDivePartyDungeon(arena: GuildProgress): DungeonId {
  const open = DUNGEON_IDS.filter(id => dungeonOpen(arena, id));
  return open.find(id => !arena.diveParties.some(party => party.destination === id)) ?? open[0] ?? 'forest';
}

// The dungeon tab: the parties the guild remembers, then an open dungeon's card, or a locked one's condition, then the
// dives and stranded groups.
export function renderDungeons(): void {
  const arena = guildArena();
  const box = $('glDungeons');
  box.replaceChildren();
  box.classList.toggle('has-parties', arena.diveParties.length > 0);
  box.append(divePartyList(arena));
  for (const model of dungeonCardsModel(arena)) box.append(dungeonCard(model));
}

// The parties, with one press to send them all and one to add a place up to the war room's count.
function divePartyList(arena: GuildProgress): HTMLElement {
  const section = document.createElement('section');
  section.className = 'dive-parties';
  const head = document.createElement('div');
  head.className = 'dive-parties-head';
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'gl-btn gl-btn-main dive-parties-launch';
  all.dataset.partyLaunchAll = '';
  all.textContent = t('guild.divePartiesLaunch');
  all.disabled = arena.diveParties.length === 0;
  const launch = document.createElement('div');
  launch.className = 'dive-parties-action';
  launch.append(all);
  const launchReason = reasonNode(arena.diveParties.length === 0 ? t('reason.noParties') : null);
  if (launchReason) launch.append(launchReason);
  head.append(heading(t('guild.divePartiesTitle'), 'gl-head dive-parties-title'), launch);
  section.append(head);
  const list = document.createElement('div');
  list.className = 'dive-party-list';
  list.dataset.count = String(Math.min(arena.diveParties.length, 3));
  for (const model of divePartyModels(arena)) list.append(divePartyCard(model));
  section.append(list);
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'gl-btn dive-party-add';
  add.dataset.partyAdd = '';
  add.textContent = t('guild.divePartyAdd');
  const addDisabled = arena.diveParties.length >= partyGroupCap(arena);
  add.disabled = addDisabled;
  const addBox = document.createElement('div');
  addBox.className = 'dive-party-add-box';
  addBox.append(add);
  const addReason = reasonNode(
    addDisabled ? t('reason.partyCap', { n: partyGroupCap(arena) }) : null,
    addDisabled ? { kind: 'warRoom' } : null,
  );
  if (addReason) addBox.append(addReason);
  section.append(addBox);
  return section;
}

function divePartyCard(model: DivePartyModel): HTMLElement {
  const card = document.createElement('article');
  card.className = 'gl-panel dive-party';
  card.dataset.party = model.id;
  const head = document.createElement('div');
  head.className = 'dive-party-head';
  const name = document.createElement('span');
  name.className = 'dive-party-name';
  name.textContent = model.name;
  const count = document.createElement('span');
  count.className = 'dive-party-count';
  count.textContent = model.count;
  head.append(name, count);
  if (model.empty) {
    const empty = document.createElement('span');
    empty.className = 'gl-chip gl-chip-zero dive-party-empty';
    empty.textContent = t('guild.divePartyEmpty');
    head.append(empty);
  }
  if (model.status) {
    const status = document.createElement('span');
    status.className = 'gl-chip dive-party-status';
    status.textContent = model.status;
    head.append(status);
  }
  const art = document.createElement('div');
  art.className = 'dive-party-art';
  art.setAttribute('aria-hidden', 'true');
  art.append(faceImage({ src: model.art }));
  const place = document.createElement('div');
  place.className = 'dive-party-place';
  const dungeon = document.createElement('span');
  dungeon.className = 'dive-party-dungeon';
  dungeon.textContent = model.dungeonName;
  const floors = document.createElement('span');
  floors.className = 'dive-party-floor';
  floors.textContent = model.floors;
  place.append(dungeon, floors);
  art.append(place);
  const main = document.createElement('div');
  main.className = 'dive-party-main';
  const membersTitle = document.createElement('span');
  membersTitle.className = 'dive-party-label';
  membersTitle.textContent = t('guild.divePartyMembers');
  const members = document.createElement('div');
  members.className = 'dive-party-members';
  for (const member of model.members) members.append(divePartyMember(member));
  main.append(membersTitle, members);
  const side = document.createElement('div');
  side.className = 'dive-party-side';
  const retreatTitle = document.createElement('span');
  retreatTitle.className = 'dive-party-label';
  retreatTitle.textContent = t('builder.retreat');
  side.append(retreatTitle);
  if (model.retreats.length === 0) {
    const none = document.createElement('span');
    none.className = 'gl-chip gl-chip-zero';
    none.textContent = t('retreat.never');
    side.append(none);
  }
  for (const text of model.retreats) {
    const chip = document.createElement('span');
    chip.className = 'gl-chip dive-party-retreat';
    chip.textContent = text;
    side.append(chip);
  }
  const actions = document.createElement('div');
  actions.className = 'dive-party-actions';
  if (model.diveIndex !== null) {
    appendDiveActions(actions, model.diveIndex);
  } else {
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'gl-btn';
    edit.dataset.partyEdit = model.id;
    edit.textContent = t('guild.divePartyEdit');
    const launch = document.createElement('button');
    launch.type = 'button';
    launch.className = 'gl-btn';
    launch.dataset.partyLaunch = model.id;
    launch.textContent = t('guild.divePartyLaunch');
    const launchDisabled = !model.launchable;
    launch.disabled = launchDisabled;
    const launchAction = document.createElement('div');
    launchAction.className = 'dive-party-action';
    launchAction.append(launch);
    const launchReason = reasonNode(
      launchDisabled ? (emptyDivePartyReason(guildArena(), model.id) ?? t('reason.partyEmpty')) : null,
    );
    if (launchReason) launchAction.append(launchReason);
    actions.append(edit, launchAction);
  }
  card.append(head, art, main, side, actions);
  return card;
}

function divePartyMember(member: DivePartyMemberModel): HTMLElement {
  const tile = document.createElement('div');
  tile.className = 'dive-party-member';
  const face = document.createElement('div');
  face.className = 'dive-party-face';
  if (member.face) face.append(faceImage({ src: member.face, className: 'seat-emblem' }));
  else face.append(faceImage({ src: emblemImage(member.classKind), className: 'seat-emblem' }));
  const seat = document.createElement('span');
  seat.className = 'dive-party-seat';
  seat.textContent = String(member.seat);
  face.append(seat);
  const name = document.createElement('span');
  name.className = 'dive-party-member-name';
  name.textContent = member.name;
  const row = document.createElement('span');
  row.className = 'dive-party-member-row';
  row.textContent = member.row;
  tile.append(face, name, row);
  return tile;
}

function dungeonCard(model: DungeonCardModel): HTMLElement {
  const card = document.createElement('div');
  card.className = 'dungeon gl-panel';
  card.dataset.dungeon = model.id;
  if (!model.open) card.classList.add('locked');
  const art = document.createElement('div');
  art.className = 'dungeon-art';
  art.setAttribute('aria-hidden', 'true');
  art.append(faceImage({ src: backdropSourceUrl(BATTLE_DUNGEON_BACKDROPS[model.id]) }));
  const body = document.createElement('div');
  body.className = 'dungeon-body';
  const head = document.createElement('div');
  head.className = 'dungeon-head';
  const name = document.createElement('span');
  name.className = 'dungeon-name';
  name.textContent = model.name;
  const mark = document.createElement('span');
  mark.className = 'dungeon-mark';
  mark.textContent = model.mark;
  head.append(name, mark);
  const facts = document.createElement('div');
  facts.className = 'dungeon-facts';
  const meta = document.createElement('span');
  meta.className = 'dungeon-meta';
  meta.textContent = model.floorText;
  const record = document.createElement('span');
  record.className = 'dungeon-record';
  record.textContent = model.recordLabel;
  const wear = document.createElement('span');
  facts.append(meta, record);
  if (model.wearShown) {
    wear.className = 'dungeon-wear';
    wear.dataset.stage = model.wearStage;
    wear.textContent = t('dungeon.wearLine', { stage: model.wearLabel, reward: model.rewardLabel });
    facts.append(wear);
  }
  body.append(head, facts, dungeonFoeList(model.foes, model.open));
  if (model.open) {
    const actions = document.createElement('div');
    actions.className = 'dungeon-actions';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'gl-btn gl-btn-main';
    go.dataset.dungeonGo = model.id;
    go.textContent = t('guild.dungeonGo');
    actions.append(go);
    if (model.rescueFloor !== null) {
      const rescue = document.createElement('button');
      rescue.type = 'button';
      rescue.className = 'gl-btn';
      rescue.dataset.dungeonRescue = model.id;
      rescue.textContent = t('guild.dungeonRescue');
      const order = document.createElement('button');
      order.type = 'button';
      order.className = 'gl-btn';
      order.dataset.dungeonRescueOrder = model.id;
      order.textContent = t('guild.rescueOrderGo', { n: model.rescueCost ?? 0 });
      actions.append(rescue, order);
    }
    body.append(actions);
  } else if (model.lockedLine) {
    const locked = document.createElement('div');
    locked.className = 'dungeon-locked-line';
    locked.textContent = model.lockedLine;
    body.append(locked);
  }
  card.append(art, body);
  return card;
}

function dungeonFoeList(kinds: readonly EnemyKind[], open: boolean): HTMLElement {
  const list = document.createElement('span');
  list.className = 'dungeon-foes';
  for (const kind of kinds) {
    const tile = document.createElement('span');
    tile.className = 'league-foe';
    tile.append(faceImage({ src: foeSourceUrl(kind), alt: open ? t(`enemy.${kind}`) : '' }));
    list.append(tile);
  }
  return list;
}

// The dives in progress and every stranded group, by dungeon and floor. The list stays empty when there is nothing.
export function renderDiveStates(): void {
  const box = $('glDiveStates');
  box.replaceChildren();
  const arena = guildArena();
  const rows: HTMLElement[] = [];
  arena.dives.forEach((dive, index) => {
    const names = dive.members.map(member => memberNameById(arena, member.id)).join(t('list.sep'));
    const row = stateRow(
      t('guild.diveStateRow', {
        floorText: dungeonFloorText(dive.dungeon, guildDiveFloor(dive)),
        total: DUNGEONS[dive.dungeon].floors.length,
        names,
      }),
    );
    const side = document.createElement('div');
    side.className = 'dive-state-actions';
    const status = document.createElement('span');
    status.className = 'gl-chip dive-state-status';
    status.textContent = t('guild.diveDiving', { floorText: dungeonFloorText(dive.dungeon, guildDiveFloor(dive)) });
    side.append(status);
    appendDiveActions(side, index);
    row.append(side);
    rows.push(row);
  });
  for (const [floor, ids] of strandedGroups(arena)) {
    const [dungeon, number] = floor.split(':');
    const names = ids.map(id => memberNameById(arena, id)).join(t('list.sep'));
    rows.push(
      stateRow(
        t('guild.strandedGroup', {
          floorText: dungeonFloorText(dungeon as DungeonId, Number(number)),
          names,
        }),
        'dive-state-stranded',
      ),
    );
  }
  if (rows.length === 0) {
    box.hidden = true;
    return;
  }
  box.append(heading(t('guild.diveStatesTitle'), 'dive-states-title'), ...rows);
  box.hidden = false;
}

function stateRow(text: string, className = ''): HTMLElement {
  const row = document.createElement('div');
  row.className = `dive-state-row ${className}`.trim();
  const label = document.createElement('span');
  label.className = 'dive-state-text';
  label.textContent = text;
  row.append(label);
  return row;
}

// The two ways into a dive that is still out: watch it from the floor it is on, or bring it home now.
function appendDiveActions(box: HTMLElement, index: number): void {
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.className = 'gl-btn dive-resume';
  resume.dataset.diveResume = String(index);
  resume.textContent = t('guild.diveResume');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'gl-btn dive-return';
  back.dataset.diveReturn = String(index);
  back.textContent = t('guild.diveReturn');
  box.append(resume, back);
}

// The stranded members grouped by dungeon and floor, deepest last.
export function strandedGroups(arena: GuildProgress): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const [id, entry] of Object.entries(arena.stranded)) {
    const key = `${entry.dungeon}:${entry.floor}`;
    const ids = groups.get(key) ?? [];
    ids.push(id);
    groups.set(key, ids);
  }
  return [...groups.entries()].sort((a, b) => {
    const [dungeonA, floorA] = a[0].split(':');
    const [dungeonB, floorB] = b[0].split(':');
    return dungeonA === dungeonB ? Number(floorA) - Number(floorB) : dungeonA.localeCompare(dungeonB);
  });
}
