// The home screen: the receptionist on the left and the cards of what the guild can do next on the right, then the way
// into the arena and the dungeons. The cards are a pure model over the guild; the draw functions below make the DOM
// from it. Everything here is provisional (仮).
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import { LEAGUES, leagueMatchIndexes, type League } from '../../data/leagues.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import {
  deployedMembers,
  facilityCost,
  firstOpenMatch,
  guildLevelCap,
  leagueConquered,
  memberLevel,
  openDungeons,
  rescueRequests,
  rosterFull,
  type GuildProgress,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { paintReceptionist } from '../parts/receptionist.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// What a card's button opens: a small tab of the guild, a dungeon's departure, or a league match's build screen.
export type HomeTarget =
  | { kind: 'reception' }
  | { kind: 'facilities' }
  | { kind: 'dungeon'; dungeon: (typeof DUNGEON_IDS)[number] }
  | { kind: 'match'; league: string; match: number };

export type HomeCardKind = 'debt' | 'rescue' | 'grow' | 'match' | 'facility' | 'scout';

// One card: the small kind, the name, the numbers, the way in, and where the way in goes.
export interface HomeCard {
  kind: HomeCardKind;
  tag: string;
  title: string;
  meta: string;
  go: string;
  target: HomeTarget;
}

export interface HomeEntry {
  tab: 'leagues' | 'dungeons';
  tag: string;
  name: string;
  meta: string;
}

// The next match still to win: the first league not conquered and its first open match. A guild past every league has
// none.
function nextMatch(arena: GuildProgress): { league: League; index: number } | null {
  for (const league of LEAGUES) {
    if (leagueConquered(arena.cleared, league)) continue;
    return { league, index: firstOpenMatch(arena.cleared, league.id) };
  }
  return null;
}

// The open dungeon whose level is closest to the guild's cap, below it first: the guild trains on the deepest ground
// it has opened. When every open dungeon stands above the cap, the lowest one is the way in.
export function homeDungeon(arena: GuildProgress, cap: number): (typeof DUNGEON_IDS)[number] | null {
  const open = openDungeons(arena);
  if (open.length === 0) return null;
  const sorted = [...open].sort((a, b) => DUNGEONS[b].level - DUNGEONS[a].level);
  return sorted.find(id => DUNGEONS[id].level <= cap) ?? sorted[sorted.length - 1]!;
}

// The deployed members' levels that are still below the guild's cap, lowest first: the grow card's count, and the sign
// that someone still has room to train. The result frame reads it to know when everyone has reached the cap.
export function growLevels(arena: GuildProgress): number[] {
  const cap = guildLevelCap(arena.conquered.length);
  return deployedMembers(arena)
    .map(member => memberLevel(arena, member.id))
    .filter(level => level < cap)
    .sort((a, b) => a - b);
}

// The cards, by priority, at most VIEW_TUNE.homeCards: the rescue, the league's loan, the members under the cap, the
// next match, and then the facility or the scout the guild can pay for while there is room.
export function homeCards(arena: GuildProgress): HomeCard[] {
  const cards: HomeCard[] = [];
  const add = (card: HomeCard): void => {
    if (cards.length < VIEW_TUNE.homeCards) cards.push(card);
  };
  const dungeonOrder = (id: (typeof DUNGEON_IDS)[number]): number => DUNGEON_IDS.indexOf(id);

  // The stranded groups, the one whose wait runs out soonest first.
  const rescued = rescueRequests(arena)
    .map(request => ({
      ...request,
      left: Math.min(...request.members.map(id => arena.stranded[id]?.left ?? Number.POSITIVE_INFINITY)),
    }))
    .filter(request => Number.isFinite(request.left))
    .sort((a, b) => a.left - b.left || dungeonOrder(a.dungeon) - dungeonOrder(b.dungeon) || a.floor - b.floor);
  for (const request of rescued) {
    add({
      kind: 'rescue',
      tag: t('home.rescue'),
      title: t('home.rescueTitle', {
        dungeon: t(`dungeon.${request.dungeon}`),
        floor: request.floor,
        n: request.members.length,
      }),
      meta: t('home.rescueMeta', { n: request.left }),
      go: t('home.goReception'),
      target: { kind: 'reception' },
    });
  }

  // The league's loan blocks the scouts and the facilities, so a debt names the dungeon that pays it back.
  const cap = guildLevelCap(arena.conquered.length);
  if (arena.money < 0) {
    const debtDungeon = homeDungeon(arena, cap);
    if (debtDungeon) {
      add({
        kind: 'debt',
        tag: t('home.debt'),
        title: t('home.debtTitle'),
        meta: t('dive.debt', { n: -arena.money }),
        go: t('home.goDungeon', { dungeon: t(`dungeon.${debtDungeon}`) }),
        target: { kind: 'dungeon', dungeon: debtDungeon },
      });
    }
  }

  // The deployed members still below the guild's cap, and the dungeon their levels suit.
  const levels = growLevels(arena);
  const dungeon = levels.length > 0 ? homeDungeon(arena, cap) : null;
  if (dungeon) {
    add({
      kind: 'grow',
      tag: t('home.grow'),
      title: t('home.growTitle', { n: levels.length }),
      meta: `${levels.map(level => t('guild.memberLevel', { n: level })).join(t('list.sep'))} / ${t('guild.levelCap', { n: cap })}`,
      go: t('home.goDungeon', { dungeon: t(`dungeon.${dungeon}`) }),
      target: { kind: 'dungeon', dungeon },
    });
  }

  // The next match of the arena.
  const next = nextMatch(arena);
  if (next) {
    const match = ARENA_MATCHES[next.index]!;
    add({
      kind: 'match',
      tag: t('home.match'),
      title: t(`arena.match.${match.id}`),
      meta: t('arena.matchLine', {
        league: t(`league.${next.league.id}`),
        n: leagueMatchIndexes(next.league).indexOf(next.index) + 1,
      }),
      go: t('home.goArena'),
      target: { kind: 'match', league: next.league.id, match: next.index },
    });
  }

  // While a place is left, a facility the guild can pay for and a scout it can afford.
  if (cards.length < VIEW_TUNE.homeCards) {
    const facility = (['barracks', 'training'] as const).find(kind => {
      const cost = facilityCost(arena, kind);
      return cost !== null && arena.money >= cost.money && arena.materials >= cost.materials;
    });
    if (facility) {
      const cost = facilityCost(arena, facility)!;
      add({
        kind: 'facility',
        tag: t('home.facility'),
        title: t(`guild.facility.${facility}`),
        meta: `${t('dive.money', { n: cost.money })}${t('builder.memberMetaSep')}${t('dive.materials', { n: cost.materials })}`,
        go: t('home.goFacilities'),
        target: { kind: 'facilities' },
      });
    }
  }
  if (cards.length < VIEW_TUNE.homeCards && !rosterFull(arena)) {
    const prices = arena.scouts.map(scout => scout.price).filter(price => arena.money >= price);
    if (prices.length > 0) {
      add({
        kind: 'scout',
        tag: t('home.scout'),
        title: t('home.scoutTitle', { n: arena.scouts.length }),
        meta: t('dive.money', { n: Math.min(...prices) }),
        go: t('home.goReception'),
        target: { kind: 'reception' },
      });
    }
  }

  return cards;
}

// The two small ways in under the cards: the arena with the next match's name, and the dungeon the guild trains in with
// its floors and level. The dungeon way in stays even before the first dungeon opens; the tab shows what is locked.
export function homeEntries(arena: GuildProgress): HomeEntry[] {
  const cap = guildLevelCap(arena.conquered.length);
  const next = nextMatch(arena);
  const league = next?.league ?? LEAGUES[LEAGUES.length - 1]!;
  const arenaMeta = next ? t(`arena.match.${ARENA_MATCHES[next.index]!.id}`) : t('guild.clear.title');
  const dungeon = homeDungeon(arena, cap) ?? DUNGEON_IDS[0]!;
  return [
    { tab: 'leagues', tag: t('home.arena'), name: t(`league.${league.id}`), meta: arenaMeta },
    {
      tab: 'dungeons',
      tag: t('home.dungeon'),
      name: t(`dungeon.${dungeon}`),
      meta: t('home.dungeonMeta', { floors: DUNGEONS[dungeon].floors.length, n: DUNGEONS[dungeon].level }),
    },
  ];
}

export function renderHome(): void {
  paintReceptionist($('glHomeReceptionist'));
  const arena = guildArena();
  const cards = homeCards(arena);
  const list = $('glHomeCards');
  list.replaceChildren(...cards.map(cardNode));
  list.hidden = cards.length === 0;
  $('glHomeHeading').hidden = cards.length === 0;
  const entries = $('glHomeEntries');
  entries.replaceChildren(...homeEntries(arena).map(entryNode));
}

// One card: the kind, the name, the numbers, and the button that goes there. The button sits across the card's rows to
// the right, and the card keeps the height its words ask for.
function cardNode(card: HomeCard): HTMLElement {
  const item = document.createElement('article');
  item.className = 'home-card gl-panel';
  item.dataset.homeCard = card.kind;
  const tag = document.createElement('span');
  tag.className = 'home-card-tag';
  tag.textContent = card.tag;
  const title = document.createElement('span');
  title.className = 'home-card-name';
  title.textContent = card.title;
  const meta = document.createElement('span');
  meta.className = 'home-card-meta';
  meta.textContent = card.meta;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'home-card-go gl-btn';
  button.dataset.homeGo = card.target.kind;
  if (card.target.kind === 'dungeon') button.dataset.homeDungeon = card.target.dungeon;
  if (card.target.kind === 'match') {
    button.dataset.homeLeague = card.target.league;
    button.dataset.homeMatch = String(card.target.match);
  }
  button.textContent = card.go;
  item.append(tag, title, meta, button);
  return item;
}

// One way in: the kind, the name and the numbers. The small tab's own click opens the tab.
function entryNode(entry: HomeEntry): HTMLElement {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'home-entry gl-panel';
  item.dataset.guildTab = entry.tab;
  item.dataset.homeEntry = entry.tab;
  const tag = document.createElement('span');
  tag.className = 'home-entry-tag';
  tag.textContent = entry.tag;
  const name = document.createElement('span');
  name.className = 'home-entry-name';
  name.textContent = entry.name;
  const meta = document.createElement('span');
  meta.className = 'home-entry-meta';
  meta.textContent = entry.meta;
  item.append(tag, name, meta);
  return item;
}
