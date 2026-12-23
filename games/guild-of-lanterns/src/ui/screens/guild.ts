// The guild screen's frame: the five top tabs and the clear screen. The lists behind each tab come from the screens
// and arrive as the painters below; the frame draws only the tab that is showing.
import { el, t } from '@engine/core/index.ts';
import { LEAGUES } from '../../data/leagues.ts';
import { homeGuide } from '../../logic/guild/guide.ts';
import {
  facilityCost,
  guildLevelCap,
  leagueConquered,
  memberDef,
  shopStock,
  trainingHallOpen,
  type GuildProgress,
} from '../../logic/arena.ts';
import {
  guildArena,
  guildParentTab,
  guildTab,
  guildTabsFor,
  setGuildParentTab,
  setGuildTab,
  type GuildParentTab,
  type GuildTab,
} from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { setSoundMenuOpen } from '../parts/soundSettings.ts';
import { memberNameText, portraitUrl } from '../members.ts';
import { closeRosterDetail, rosterCardFlags } from './roster.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The five tabs along the bottom or the top band, in the order the HTML lays them out.
export const GUILD_PARENT_TABS: readonly GuildParentTab[] = ['home', 'leagues', 'dungeons', 'roster', 'guild'];

export interface GuildParentItem {
  id: GuildParentTab;
  active: boolean;
  badge: number;
  next: boolean;
}

export interface GuildTabItem {
  id: GuildTab;
  active: boolean;
  badge: number;
}

export interface GuildFrameModel {
  parent: GuildParentTab;
  parents: GuildParentItem[];
  tab: GuildTab;
  tabs: GuildTabItem[];
  badges: GuildTabBadges;
  showClearRecord: boolean;
}

export type GuildTabBadges = Record<GuildTab, number>;

// The count on each small tab: the companions who can retire or have something to equip, the shop items and scout
// candidates not looked at yet, and the facilities this money and these materials can build or extend now.
export function guildTabBadges(arena: GuildProgress): GuildTabBadges {
  return {
    leagues: 0,
    dungeons: 0,
    roster: rosterBadgeCount(arena),
    archive: 0,
    reception: unseenScoutCount(arena),
    facilities: facilityBadgeCount(arena),
    shop: unseenShopCount(arena),
  };
}

function rosterBadgeCount(arena: GuildProgress): number {
  let count = 0;
  for (const id of arena.roster) {
    const flags = rosterCardFlags(arena, id);
    if (!flags) continue;
    if (flags.canEquip || flags.canRetire) count++;
  }
  return count;
}

function unseenShopCount(arena: GuildProgress): number {
  const seen = new Set(arena.seenShop);
  return shopStock(arena).filter(item => !seen.has(item.id)).length;
}

function unseenScoutCount(arena: GuildProgress): number {
  const seen = new Set(arena.seenScouts);
  return arena.scouts.filter(candidate => !seen.has(candidate.id)).length;
}

const FACILITY_KINDS = ['barracks', 'warRoom', 'training'] as const;

function facilityBadgeCount(arena: GuildProgress): number {
  let count = 0;
  for (const kind of FACILITY_KINDS) {
    if (kind === 'training' && !trainingHallOpen(arena)) continue;
    const cost = facilityCost(arena, kind);
    if (!cost) continue;
    if (arena.money >= cost.money && arena.materials >= cost.materials) count++;
  }
  return count;
}

// The frame's choices: which tab and destination are open, and the clear record's button once every league is
// conquered. A tab carries the sum of the counts of the destinations behind it.
export function guildFrameModel(arena: GuildProgress, parent: GuildParentTab, tab: GuildTab): GuildFrameModel {
  const badges = guildTabBadges(arena);
  const nextParent = homeGuide(arena).parent;
  return {
    parent,
    parents: GUILD_PARENT_TABS.map(id => ({
      id,
      active: id === parent,
      badge: guildTabsFor(id).reduce((sum, child) => sum + badges[child], 0),
      next: id === nextParent,
    })),
    tab,
    tabs: guildTabsFor(parent).map(id => ({ id, active: id === tab, badge: badges[id] })),
    badges,
    showClearRecord: allLeaguesConquered(arena),
  };
}

export function allLeaguesConquered(arena: GuildProgress): boolean {
  return LEAGUES.every(league => leagueConquered(arena.cleared, league));
}

export interface GuildClearMember {
  id: string;
  classKind: string;
  face: string;
  faceColor: string;
  alt: string;
}

export interface GuildClearModel {
  title: string;
  leagues: string[];
  members: GuildClearMember[];
  line: string;
}

// The clear screen's content: the four league names and the portraits of every member the leagues brought.
export function guildClearModel(arena: GuildProgress): GuildClearModel {
  const members: GuildClearMember[] = [];
  for (const id of arena.roster) {
    const member = memberDef(arena, id);
    if (!member) continue;
    members.push({
      id,
      classKind: member.classKind,
      face: member.face,
      faceColor: member.faceColor,
      alt: memberNameText(member),
    });
  }
  return {
    title: t('guild.clear.title'),
    leagues: LEAGUES.map(league => t(`league.${league.id}`)),
    members,
    line: t('guild.clear.line'),
  };
}

// The lists the frame's tabs draw, one painter per pane. The frame calls only the open tab's painters.
export interface GuildPanes {
  home(): void;
  leagues(): void;
  matches(): void;
  roster(): void;
  archive(): void;
  dungeons(): void;
  dives(): void;
  reception(): void;
  facilities(): void;
  shop(): void;
}

export function renderGuild(panes: GuildPanes): void {
  const model = guildFrameModel(guildArena(), guildParentTab(), guildTab());
  document.querySelectorAll<HTMLElement>('#glGuild .roster-detail').forEach(node => node.remove());
  renderGuildTabs(model);
  renderGuildPurse();
  renderGuildCap();
  renderClearRecord(model.showClearRecord);
  if (model.parent === 'home') {
    panes.home();
    return;
  }
  switch (model.tab) {
    case 'leagues':
      panes.leagues();
      panes.matches();
      break;
    case 'roster':
      panes.roster();
      break;
    case 'archive':
      panes.archive();
      break;
    case 'dungeons':
      panes.dungeons();
      panes.dives();
      break;
    case 'reception':
      panes.reception();
      break;
    case 'facilities':
      panes.facilities();
      break;
    case 'shop':
      panes.shop();
      break;
  }
  // Looking at the shop or the desk marks its goods and candidates as seen, then takes their badge away.
  if (markTabSeen(model.tab)) {
    writeGuildProgress(guildArena());
    renderGuildTabs(guildFrameModel(guildArena(), guildParentTab(), guildTab()));
  }
}

// Mark the open tab's goods or candidates as seen. The pane drew just before this, so its cards still carry NEW.
function markTabSeen(tab: GuildTab): boolean {
  const arena = guildArena();
  if (tab === 'shop') {
    const next = shopStock(arena).map(item => item.id);
    if (sameIds(next, arena.seenShop)) return false;
    arena.seenShop = next;
    return true;
  }
  if (tab === 'reception') {
    const next = arena.scouts.map(candidate => candidate.id);
    if (sameIds(next, arena.seenScouts)) return false;
    arena.seenScouts = next;
    return true;
  }
  return false;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

// The tab clicks: a tab opens the destination that list had, and a switch above the content opens its own list.
export function wireGuildTabs(panes: GuildPanes): void {
  $('glGuildTabs').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-guild-parent]');
    if (!button) return;
    setSoundMenuOpen(false);
    closeRosterDetail();
    setGuildParentTab((button.dataset.guildParent as GuildParentTab) ?? 'home');
    renderGuild(panes);
  });
  $('glGuild').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-guild-tab]');
    if (!button) return;
    setSoundMenuOpen(false);
    closeRosterDetail();
    setGuildTab((button.dataset.guildTab as GuildTab) ?? 'leagues');
    renderGuild(panes);
  });
}

function renderGuildTabs(model: GuildFrameModel): void {
  document.querySelectorAll<HTMLButtonElement>('#glGuildTabs [data-guild-parent]').forEach(button => {
    const item = model.parents.find(entry => entry.id === button.dataset.guildParent);
    button.classList.toggle('active', item?.active === true);
    renderTabBadge(button, item?.badge ?? 0);
    renderTabNext(button, item?.next === true);
  });
  document.querySelectorAll<HTMLElement>('#glGuild [data-guild-switch]').forEach(row => {
    const shown = row.dataset.guildSwitch === model.parent;
    row.hidden = !shown;
    const desc = row.querySelector<HTMLElement>('[data-guild-switch-desc]');
    if (desc && shown) desc.textContent = t(`guild.${model.tab}Desc`);
    row.querySelectorAll<HTMLButtonElement>('[data-guild-tab]').forEach(button => {
      const item = model.tabs.find(entry => entry.id === button.dataset.guildTab);
      button.classList.toggle('active', shown && item?.active === true);
      renderTabBadge(button, model.badges[button.dataset.guildTab as GuildTab] ?? 0);
    });
  });
  const shown = model.parent === 'home' ? 'home' : model.tab;
  document.querySelectorAll<HTMLElement>('#glGuild [data-guild-panel]').forEach(panel => {
    panel.hidden = panel.dataset.guildPanel !== shown;
  });
}

function renderTabBadge(button: HTMLButtonElement, count: number): void {
  const existing = button.querySelector<HTMLElement>(':scope > [data-guild-badge]');
  if (count <= 0) {
    existing?.remove();
    return;
  }
  const badge = existing ?? document.createElement('span');
  if (!existing) {
    badge.className = 'guild-tab-badge';
    badge.dataset.guildBadge = '';
    button.append(badge);
  }
  badge.textContent = String(count);
}

// The one mark for the parent tab that holds the receptionist's next stop. A small diamond, unlike the round count
// badge beside it.
function renderTabNext(button: HTMLButtonElement, next: boolean): void {
  const existing = button.querySelector<HTMLElement>(':scope > [data-guild-next]');
  if (!next) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const mark = document.createElement('span');
  mark.className = 'guild-tab-next';
  mark.dataset.guildNext = '';
  mark.setAttribute('aria-hidden', 'true');
  mark.title = t('home.guideMark');
  button.append(mark);
}

function renderClearRecord(show: boolean): void {
  $('glClearRecord').hidden = !show;
}

// The guild's money and materials beside the top tabs, and its level cap after them. A guild in debt shows the money
// in the danger colour.
function renderGuildPurse(): void {
  const arena = guildArena();
  const money = $('glGuildMoney');
  money.textContent = t('dive.money', { n: arena.money });
  money.classList.toggle('debt', arena.money < 0);
  $('glGuildMaterials').textContent = t('dive.materials', { n: arena.materials });
}

// The guild's level cap beside the top tabs: the level its members can reach right now.
function renderGuildCap(): void {
  const arena = guildArena();
  $('glGuildCap').textContent = t('guild.levelCap', { n: guildLevelCap(arena.conquered.length) });
}

// The clear screen waits for every league, then shows once.
export function showClearIfWon(playClearJingle: () => void): void {
  const arena = guildArena();
  if (arena.clearSeen || !allLeaguesConquered(arena)) return;
  arena.clearSeen = true;
  writeGuildProgress(arena);
  openClear(playClearJingle);
}

export function openClear(playClearJingle: () => void): void {
  renderClearScreen();
  $('glClear').hidden = false;
  playClearJingle();
}

// Hiding the screen is the frame's; going back to the guild is the page's next step.
export function closeClear(backToGuild: () => void): void {
  $('glClear').hidden = true;
  backToGuild();
}

function renderClearScreen(): void {
  const model = guildClearModel(guildArena());
  $('glClearTitle').textContent = model.title;
  const leagues = $('glClearLeagues');
  leagues.replaceChildren();
  for (const name of model.leagues) {
    const item = document.createElement('span');
    item.className = 'clear-league';
    item.textContent = name;
    leagues.append(item);
  }
  const members = $('glClearMembers');
  members.replaceChildren();
  for (const member of model.members) {
    const item = document.createElement('div');
    item.className = 'clear-member';
    const portrait = faceImage({
      className: 'clear-portrait',
      src: portraitUrl(member.face, member.faceColor) ?? emblemImage(member.classKind),
      alt: member.alt,
    });
    item.append(portrait);
    members.append(item);
  }
  $('glClearLine').textContent = model.line;
}
