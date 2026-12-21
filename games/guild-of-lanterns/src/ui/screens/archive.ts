// The guild's archive tab: the condition, action and rule-slot cards. The choices are pure models; the draw functions
// below make the DOM from them.
import { el, t } from '@engine/core/index.ts';
import {
  archivePartHolders,
  arenaFresh,
  guildParts,
  memberDef,
  rewardPartSources,
  type ArenaParts,
  type GuildProgress,
  type RewardPartSource,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { memberFaceUrl, memberNameText } from '../members.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { makeCondition } from '../save.ts';
import { rosterDetailElement } from './roster.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// A part's holders: "all" when every member of the guild holds it, otherwise their ids in the roster's order.
export interface ArchiveHoldersModel {
  all: boolean;
  ids: string[];
}

export interface ArchiveItemModel {
  key: string;
  name: string;
  desc: string;
  fresh: boolean;
  holders: ArchiveHoldersModel | null;
  source: string | null;
  locked: boolean;
}

export interface ArchiveGroupModel {
  title: string;
  items: ArchiveItemModel[];
}

export interface ArchiveModel {
  groups: ArchiveGroupModel[];
}

export interface ArchiveRenderOptions {
  // How many opponents the skills' effect lines name, as the build screen counts them.
  opponentCount: number;
}

// The archive's three lists: the conditions, the actions, then the rule slots. A held part carries the members who hold
// it; a rule slot the guild has not reached yet stays behind a lock that names where it comes from.
export function archiveModel(arena: GuildProgress, opponentCount: number): ArchiveModel {
  const parts = guildParts(arena);
  const sources = rewardPartSources();
  return {
    groups: [
      { title: t('arena.partKind.condition'), items: conditionItems(arena, parts) },
      { title: t('arena.partKind.action'), items: actionItems(arena, parts, sources, opponentCount) },
      { title: t('arena.partKind.slots'), items: slotItems(arena, parts, sources) },
    ],
  };
}

function conditionItems(arena: GuildProgress, parts: ArenaParts): ArchiveItemModel[] {
  return parts.conditions.map(condition =>
    heldItem(
      arena,
      `condition:${condition}`,
      t(`condition.${condition}`),
      describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
      arenaFresh(arena.fresh, 'condition', condition),
      archivePartHolders(arena, parts, 'condition', condition),
    ),
  );
}

function actionItems(
  arena: GuildProgress,
  parts: ArenaParts,
  sources: readonly RewardPartSource[],
  opponentCount: number,
): ArchiveItemModel[] {
  const items = parts.actions.map(action =>
    heldItem(
      arena,
      `action:${action}`,
      t(`action.${action}`),
      describeAction(action, opponentCount || undefined),
      arenaFresh(arena.fresh, 'action', action),
      archivePartHolders(arena, parts, 'action', action),
    ),
  );
  for (const source of sources) {
    if (source.part.kind !== 'action') continue;
    if (parts.actions.includes(source.part.action)) continue;
    items.push(lockedItem(`action:${source.part.action}`, t(`action.${source.part.action}`), source));
  }
  return items;
}

function slotItems(arena: GuildProgress, parts: ArenaParts, sources: readonly RewardPartSource[]): ArchiveItemModel[] {
  const items = [heldItem(arena, `slots:${parts.slots}`, t('guild.archive.slot', { n: parts.slots }), '', false, [])];
  for (const source of sources) {
    if (source.part.kind !== 'slots') continue;
    if (source.part.slots <= parts.slots) continue;
    items.push(lockedItem(`slots:${source.part.slots}`, t('guild.archive.slot', { n: source.part.slots }), source));
  }
  return items;
}

function heldItem(
  arena: GuildProgress,
  key: string,
  name: string,
  desc: string,
  fresh: boolean,
  holders: readonly string[],
): ArchiveItemModel {
  return { key, name, desc, fresh, holders: holdersModel(arena, holders), source: null, locked: false };
}

// The members who hold a part, or one word when every member does. A part no one holds leaves the line out.
function holdersModel(arena: GuildProgress, ids: readonly string[]): ArchiveHoldersModel | null {
  if (ids.length === 0) return null;
  return { all: ids.length >= arena.roster.length, ids: [...ids] };
}

// A part still behind a lock: its name and the league and match that bring it, after the parts the guild holds.
function lockedItem(key: string, name: string, source: RewardPartSource): ArchiveItemModel {
  const league = t(`league.${source.league.id}`);
  const match = t(`arena.match.${source.match.id}`);
  return {
    key,
    name,
    desc: '',
    fresh: false,
    holders: null,
    source: source.conquest
      ? t('guild.archive.sourceConquest', { league, match })
      : t('guild.archive.source', { league, match }),
    locked: true,
  };
}

export function renderArchive(options: ArchiveRenderOptions): void {
  const box = $('glArchive');
  box.replaceChildren();
  const model = archiveModel(guildArena(), options.opponentCount);
  for (const group of model.groups) box.append(archiveGroup(group));
  const panel = box.closest<HTMLElement>('.guild-panel');
  if (!panel) return;
  panel.querySelector('.roster-detail')?.remove();
  const detail = rosterDetailElement(options.opponentCount);
  if (detail) panel.append(detail);
}

// One kind of part under its own heading, so the archive reads as three small lists.
function archiveGroup(group: ArchiveGroupModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'archive-group';
  const list = document.createElement('div');
  list.className = 'archive-list';
  list.append(...group.items.map(archiveItem));
  section.append(heading(group.title, 'archive-group-title', 'h3'), list);
  return section;
}

function archiveItem(item: ArchiveItemModel): HTMLElement {
  const node = document.createElement('div');
  node.className = item.locked ? 'archive-item gl-panel locked' : 'archive-item gl-panel';
  node.dataset.archiveKey = item.key;
  if (item.fresh) node.classList.add('fresh');
  const head = document.createElement('div');
  head.className = 'archive-head';
  const name = document.createElement('span');
  name.className = 'archive-name';
  name.textContent = item.name;
  head.append(name);
  if (item.locked) {
    const mark = document.createElement('span');
    mark.className = 'archive-lock';
    mark.textContent = t('guild.locked');
    head.append(mark);
  } else {
    if (item.holders) head.append(archiveHolders(item.holders));
    if (item.fresh) {
      const mark = document.createElement('span');
      mark.className = 'archive-new';
      mark.textContent = t('builder.new');
      head.append(mark);
    }
  }
  node.append(head);
  if (item.locked && item.source) {
    const line = document.createElement('div');
    line.className = 'archive-source';
    line.textContent = item.source;
    node.append(line);
  } else if (item.desc) {
    const line = document.createElement('div');
    line.className = 'archive-desc';
    line.textContent = item.desc;
    node.append(line);
  }
  return node;
}

// The faces of the members who hold a part, or one word when every member does. Each face keeps the member's name in
// its title and opens the member's detail; the card stays names and numbers.
function archiveHolders(holders: ArchiveHoldersModel): HTMLElement {
  const box = document.createElement('span');
  box.className = 'archive-holders';
  if (holders.all) {
    const all = document.createElement('span');
    all.className = 'archive-all';
    all.textContent = t('guild.archive.all');
    box.append(all);
    return box;
  }
  for (const id of holders.ids) {
    const member = memberDef(guildArena(), id);
    const title = member ? memberNameText(member) : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'archive-holder';
    button.dataset.facilityOpenMember = id;
    button.setAttribute('aria-label', title);
    button.append(
      faceImage({
        className: 'archive-face',
        src: member ? (memberFaceUrl(member) ?? emblemImage(member.classKind)) : '',
        title,
      }),
    );
    box.append(button);
  }
  return box;
}
