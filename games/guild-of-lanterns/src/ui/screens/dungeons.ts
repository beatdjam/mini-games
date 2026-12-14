// The guild's dungeons tab: the dungeon cards and the dives and stranded groups below them. The cards are a pure model;
// the draw functions below make the DOM from it.
import { el, t } from '@engine/core/index.ts';
import { DUNGEONS, DUNGEON_IDS } from '../../data/dungeons.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import type { DungeonId, EnemyKind } from '../../data/types.ts';
import { BATTLE_DUNGEON_BACKDROPS } from '../../data/view.ts';
import { dungeonOpen, type GuildProgress } from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { backdropSourceUrl } from '../fight/backdrop.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { foeSourceUrl } from '../monsters.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface DungeonCardModel {
  id: DungeonId;
  open: boolean;
  name: string;
  mark: string;
  floorText: string;
  foes: EnemyKind[];
  rescueFloor: number | null;
  lockedLine: string | null;
}

// The dungeon cards' choices: which dungeon is open, the floors and foes it brings, and the rescue way in when a
// member waits inside.
export function dungeonCardsModel(arena: GuildProgress): DungeonCardModel[] {
  return DUNGEON_IDS.map(id => {
    const def = DUNGEONS[id];
    const open = dungeonOpen(arena, id);
    return {
      id,
      open,
      name: t(`dungeon.${id}`),
      mark: open ? t('guild.open') : t('guild.locked'),
      floorText: t('guild.dungeonFloors', { n: def.floors.length }),
      foes: dungeonEnemyKinds(id),
      rescueFloor: deepestStrandedFloor(arena, id),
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

// The dungeon tab: an open dungeon's card, or a locked one's condition, then the dives and stranded groups.
export function renderDungeons(): void {
  const box = $('glDungeons');
  box.replaceChildren();
  for (const model of dungeonCardsModel(guildArena())) box.append(dungeonCard(model));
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
  const meta = document.createElement('div');
  meta.className = 'dungeon-meta';
  meta.textContent = model.floorText;
  body.append(head, meta, dungeonFoeList(model.foes, model.open));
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
      actions.append(rescue);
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
    const names = dive.members.map(member => t(`member.${member.id}`)).join(t('list.sep'));
    const row = stateRow(
      t('guild.diveStateRow', {
        dungeon: t(`dungeon.${dive.dungeon}`),
        floor: Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length),
        total: DUNGEONS[dive.dungeon].floors.length,
        names,
      }),
    );
    const resume = document.createElement('button');
    resume.type = 'button';
    resume.className = 'gl-btn dive-resume';
    resume.dataset.diveResume = String(index);
    resume.textContent = t('guild.diveResume');
    row.append(resume);
    rows.push(row);
  });
  for (const [floor, ids] of strandedGroups(arena)) {
    const [dungeon, number] = floor.split(':');
    const names = ids.map(id => t(`member.${id}`)).join(t('list.sep'));
    rows.push(
      stateRow(
        t('guild.strandedGroup', {
          dungeon: t(`dungeon.${dungeon}`),
          floor: number,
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
  row.textContent = text;
  return row;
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
