// The home screen: the receptionist on the left and the notice board of the guild's current state on the right, then
// the way into the arena and the dungeons. The cards are a pure model over the guild; the draw functions below make the
// DOM from it. Everything here is provisional (仮).
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { BOSSES } from '../../data/bosses.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import { LEAGUES } from '../../data/leagues.ts';
import {
  arenaEnemyLevel,
  bossDungeon,
  deployedMembers,
  guildLevelCap,
  homeDungeon,
  homeGuide,
  leagueBossGateMissing,
  memberDef,
  memberLevel,
  nextGoal,
  nextMatch,
  facilityCost,
  readyMemberIds,
  rescueRequests,
  trainingHallOpen,
  type GuideTarget,
  type GuildProgress,
  type HomeGuide,
} from '../../logic/arena.ts';
import { guildDiveFloor } from '../../logic/guildDive.ts';
import { guildArena } from '../app/state.ts';
import { dungeonFloorText } from '../floorName.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { paintReceptionist } from '../parts/receptionist.ts';
import { reasonNode } from '../reasons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// What a card's button opens: a small tab of the guild, a dungeon's departure, or a league match's build screen.
export type HomeTarget =
  | { kind: 'reception' }
  | { kind: 'roster' }
  | { kind: 'facilities' }
  | { kind: 'dungeons' }
  | { kind: 'dungeon'; dungeon: (typeof DUNGEON_IDS)[number]; rescueFloor?: number }
  | { kind: 'match'; league: string; match: number }
  | { kind: 'dive'; index: number }
  | { kind: 'member'; member: string };

export { homeDungeon, homeGuide } from '../../logic/arena.ts';

export type HomeCardKind = 'training' | 'debt' | 'rescue' | 'dive' | 'member' | 'match';

// One way from a card: the words, the way in, and why it cannot be pressed when it cannot.
export interface HomeAction {
  id: 'self' | 'order' | 'go';
  go: string;
  target: HomeTarget;
  disabled: boolean;
  reason: string | null;
}

// One card: the small kind, the name, the numbers, the way in, and where the way in goes. A card with two ways keeps
// both in `actions`; `go` and `target` name the first.
export interface HomeCard {
  kind: HomeCardKind;
  tag: string;
  title: string;
  meta: string;
  go: string;
  target: HomeTarget;
  actions?: HomeAction[];
}

export interface HomeEntry {
  tab: 'leagues' | 'dungeons';
  tag: string;
  name: string;
  meta: string;
}

// The deployed members' levels that are still below the guild's cap, lowest first: the sign that someone still has room
// to train. The result frame reads it to know when everyone has reached the cap.
export function growLevels(arena: GuildProgress): number[] {
  const cap = guildLevelCap(arena.conquered.length);
  return deployedMembers(arena)
    .map(member => memberLevel(arena, member.id))
    .filter(level => level < cap)
    .sort((a, b) => a - b);
}

// The guild's companions, the whole roster but the retired and the training hall's teachers and apprentices. A member
// out on a dive, stranded or downed still counts. The levels come lowest first for the home card's range.
export function companionLevels(arena: GuildProgress): number[] {
  const apprentices = new Set(Object.values(arena.apprentices));
  return arena.roster
    .filter(
      id =>
        memberDef(arena, id) !== undefined &&
        !arena.retired.includes(id) &&
        !arena.teachers.includes(id) &&
        !apprentices.has(id),
    )
    .map(id => memberLevel(arena, id))
    .sort((a, b) => a - b);
}

// The board's cards, top to bottom: the training hall's one-time notice, the stranded groups, the next match, the
// guild's companions, and the league's loan. A card states what is true now; nothing here tells the player what to do.
// A card whose way in is the receptionist's next stop is left out, so the home has one main way to that screen.
export function homeCards(arena: GuildProgress, guide: HomeGuide | null = homeGuide(arena)): HomeCard[] {
  const cards: HomeCard[] = [];
  const add = (card: HomeCard): void => {
    cards.push(card);
  };
  const dungeonOrder = (id: (typeof DUNGEON_IDS)[number]): number => DUNGEON_IDS.indexOf(id);

  // The training hall's one-time notice: from its unlock until the guild builds it or takes the notice. It comes first
  // so the unlock is seen even when the other cards fill the board.
  const trainingNotice = trainingHallOpen(arena) && arena.trainingStage === 0 && !arena.trainingNoticeSeen;
  if (trainingNotice) {
    const cost = facilityCost(arena, 'training');
    add({
      kind: 'training',
      tag: t('home.facility'),
      title: t('home.trainingTitle'),
      meta: cost
        ? `${t('dive.money', { n: cost.money })}${t('builder.memberMetaSep')}${t('dive.materials', { n: cost.materials })}`
        : '',
      go: t('home.goFacilities'),
      target: { kind: 'facilities' },
    });
  }

  // The stranded groups, the one whose wait runs out soonest first.
  const rescued = rescueRequests(arena)
    .map(request => ({
      ...request,
      left: Math.min(...request.members.map(id => arena.stranded[id]?.left ?? Number.POSITIVE_INFINITY)),
    }))
    .filter(request => Number.isFinite(request.left))
    .sort((a, b) => a.left - b.left || dungeonOrder(a.dungeon) - dungeonOrder(b.dungeon) || a.floor - b.floor);
  const rescueReason = readyMemberIds(arena).length > 0 ? null : t('reason.noRescueMembers');
  for (const request of rescued) {
    const self: HomeAction = {
      id: 'self',
      go: t('guild.rescueSelfGo'),
      target: { kind: 'dungeon', dungeon: request.dungeon, rescueFloor: request.floor },
      disabled: rescueReason !== null,
      reason: rescueReason,
    };
    const order: HomeAction = {
      id: 'order',
      go: t('guild.rescueOrderGo', { n: request.cost }),
      target: { kind: 'reception' },
      disabled: false,
      reason: null,
    };
    add({
      kind: 'rescue',
      tag: t('home.rescue'),
      title: t('home.rescueTitle', {
        floorText: dungeonFloorText(request.dungeon, request.floor),
        n: request.members.length,
      }),
      meta: t('home.rescueMeta', { n: request.left }),
      go: self.go,
      target: self.target,
      actions: [self, order],
    });
  }

  // The dives still out, in dungeon order and shallowest floor first.
  const diving = [...arena.dives]
    .filter(dive => !dive.end)
    .sort((a, b) => dungeonOrder(a.dungeon) - dungeonOrder(b.dungeon) || a.floorIndex - b.floorIndex);
  for (const dive of diving) {
    add({
      kind: 'dive',
      tag: t('home.dive'),
      title: t('home.diveTitle', {
        floorText: dungeonFloorText(dive.dungeon, guildDiveFloor(dive)),
      }),
      meta: t('guild.divePartyCount', { n: dive.members.length }),
      go: t('home.goDungeons'),
      target: { kind: 'dungeons' },
    });
  }

  // The next match of the arena, or the next goal at a boss gate: the dungeon where the gate's boss waits.
  const next = nextMatch(arena);
  if (next) {
    const gate = leagueBossGateMissing(next.league, arena.bosses);
    if (gate) {
      const dungeon = bossDungeon(gate)!;
      add({
        kind: 'match',
        tag: t('home.nextGoal'),
        title: t(`enemy.${BOSSES[gate].enemy}`),
        meta: t('home.bossGateOpen', { league: t(`league.${next.league.id}.short`) }),
        go: t('home.goDungeon', { dungeon: t(`dungeon.${dungeon}`) }),
        target: { kind: 'dungeon', dungeon },
      });
    } else {
      const match = ARENA_MATCHES[next.index]!;
      add({
        kind: 'match',
        tag: t('home.match'),
        title: t(`arena.match.${match.id}`),
        meta: t('guild.enemyLevelOne', { n: arenaEnemyLevel(next.index) }),
        go: t('home.goArena'),
        target: { kind: 'match', league: next.league.id, match: next.index },
      });
    }
  }

  // The guild's companions: how many there are, their level range and the guild's cap.
  const cap = guildLevelCap(arena.conquered.length);
  const levels = companionLevels(arena);
  if (levels.length > 0) {
    const low = levels[0]!;
    const high = levels[levels.length - 1]!;
    add({
      kind: 'member',
      tag: t('home.companions'),
      title: t('home.companionCount', { n: levels.length }),
      meta:
        low === high
          ? t('home.companionLevelOne', { n: low, cap })
          : t('home.companionLevels', { min: low, max: high, cap }),
      go: t('home.goRoster'),
      target: { kind: 'roster' },
    });
  }

  // The league's loan.
  if (arena.money < 0) {
    add({
      kind: 'debt',
      tag: t('home.debt'),
      title: String(-arena.money),
      meta: '',
      go: t('home.goReception'),
      target: { kind: 'reception' },
    });
  }

  if (!guide) return cards;
  return cards.filter(card => !cardMatchesGuide(card, guide));
}

// Whether a card opens the same place as the receptionist's next stop.
function cardMatchesGuide(card: HomeCard, guide: HomeGuide): boolean {
  return sameHomeTarget(card.target, guide.target);
}

function sameHomeTarget(target: HomeTarget, guide: GuideTarget): boolean {
  if (target.kind !== guide.kind) return false;
  if (target.kind === 'dungeon' && guide.kind === 'dungeon') {
    return target.dungeon === guide.dungeon && (target.rescueFloor ?? null) === (guide.rescueFloor ?? null);
  }
  if (target.kind === 'match' && guide.kind === 'match') {
    return target.league === guide.league && target.match === guide.match;
  }
  if (target.kind === 'dive' && guide.kind === 'dive') return target.index === guide.index;
  if (target.kind === 'member' && guide.kind === 'member') return target.member === guide.member;
  return target.kind === 'facilities' && guide.kind === 'facilities';
}

// The two small ways in under the cards: the arena with the next match's name, and one dungeon with its floors and
// level. The dungeon way in stays even before the first dungeon opens, and says which league opens it.
export function homeEntries(arena: GuildProgress): HomeEntry[] {
  const cap = guildLevelCap(arena.conquered.length);
  const next = nextMatch(arena);
  const league = next?.league ?? LEAGUES[LEAGUES.length - 1]!;
  const arenaMeta = next ? t(`arena.match.${ARENA_MATCHES[next.index]!.id}`) : t('guild.clear.title');
  const openDungeon = homeDungeon(arena, cap);
  const dungeon = openDungeon ?? DUNGEON_IDS[0]!;
  const dungeonMeta = openDungeon
    ? t('home.dungeonMeta', { floors: DUNGEONS[dungeon].floors.length, n: DUNGEONS[dungeon].level })
    : t('guild.dungeonLocked', { league: t(`league.${DUNGEONS[dungeon].openLeague}`) });
  return [
    { tab: 'leagues', tag: t('home.arena'), name: t(`league.${league.id}`), meta: arenaMeta },
    {
      tab: 'dungeons',
      tag: t('home.dungeon'),
      name: t(`dungeon.${dungeon}`),
      meta: dungeonMeta,
    },
  ];
}

export function renderHome(): void {
  paintReceptionist($('glHomeReceptionist'));
  const arena = guildArena();
  const guide = homeGuide(arena);
  const cards = homeCards(arena, guide);
  const list = $('glHomeCards');
  list.replaceChildren(...cards.map(cardNode));
  list.hidden = cards.length === 0;
  const loss = $('glHomeLoss');
  loss.textContent = arena.homeLossFact ?? '';
  loss.hidden = arena.homeLossFact === null;
  const inheritance = $('glHomeInheritance');
  inheritance.textContent = arena.homeInheritanceFact ?? '';
  inheritance.hidden = arena.homeInheritanceFact === null;
  $('glHomeHeading').hidden = false;
  $('glHomeBubble').hidden = false;
  $('glHomeGoal').textContent = nextGoal(arena);
  $('glHomeGuideText').textContent = guide.text;
  const guideButton = $<HTMLButtonElement>('glHomeGuideGo');
  guideButton.textContent = guide.label;
  applyHomeTarget(guideButton, guide.target);
  $('glHomeGreeting').textContent = t('home.noticeCount', { n: cards.length });
  const entries = $('glHomeEntries');
  entries.replaceChildren(...homeEntries(arena).map(entryNode));
}

// Take the training hall's notice away once the player has followed it. Building the hall takes it away too.
export function dismissTrainingNotice(): void {
  const arena = guildArena();
  if (arena.trainingNoticeSeen) return;
  arena.trainingNoticeSeen = true;
  writeGuildProgress(arena);
}

// One card: the kind, the name, the numbers, and the buttons that go there. The buttons sit across the card's rows to
// the right, and the card keeps the height its words ask for.
function cardNode(card: HomeCard): HTMLElement {
  const item = document.createElement('article');
  item.className = 'home-card gl-panel';
  if (card.kind === 'rescue') item.classList.add('home-card-alert');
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
  const actions = card.actions ?? [{ id: 'go', go: card.go, target: card.target, disabled: false, reason: null }];
  if (actions.length > 1) item.classList.add('home-card-multi');
  const actionBox = document.createElement('div');
  actionBox.className = 'home-card-actions';
  for (const action of actions) actionBox.append(cardActionNode(card.kind, action));
  item.append(tag, title, meta, actionBox);
  return item;
}

// The data the click walks with: the kind of way in and the place it names. The home's guide button and the cards
// share it, so the same click handler opens both.
function applyHomeTarget(button: HTMLButtonElement, target: HomeTarget): void {
  button.dataset.homeGo = target.kind;
  if (target.kind === 'dungeon') {
    button.dataset.homeDungeon = target.dungeon;
    if (target.rescueFloor !== undefined) button.dataset.homeRescue = String(target.rescueFloor);
  }
  if (target.kind === 'match') {
    button.dataset.homeLeague = target.league;
    button.dataset.homeMatch = String(target.match);
  }
  if (target.kind === 'dive') button.dataset.homeDive = String(target.index);
  if (target.kind === 'member') button.dataset.homeMember = target.member;
}

function cardActionNode(kind: HomeCardKind, action: HomeAction): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'home-card-action';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'home-card-go gl-btn';
  button.dataset.homeAction = action.id;
  applyHomeTarget(button, action.target);
  if (kind === 'training') button.dataset.homeNotice = 'training';
  button.disabled = action.disabled;
  button.textContent = action.go;
  wrap.append(button);
  const reason = reasonNode(action.reason);
  if (reason) wrap.append(reason);
  return wrap;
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
