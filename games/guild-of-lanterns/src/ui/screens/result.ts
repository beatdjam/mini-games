// The result frame: the battle's win or loss, the league's rewards and conquest, the dive's floors, and the small
// button that opens the frame again. The words and rows come from pure models; the draws below make the DOM from them.
// The frame also owns the fight's four way-on buttons while it shows: it moves them under itself and puts them back.
import { el, pct, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import { musicVolume, sfx } from '@engine/audio/index.ts';
import type { ArenaExample, ArenaMatch, ArenaPart } from '../../data/arena.ts';
import { BOSSES } from '../../data/bosses.ts';
import { LEAGUES } from '../../data/leagues.ts';
import { MUSIC_TUNE, type JingleKind } from '../../data/music.ts';
import type { GuildMember } from '../../data/roster.ts';
import type { GambitCondition } from '../../data/gambits.ts';
import { SFX_GAP, SFX_TUNE } from '../../data/sfx.ts';
import type { BossId, DungeonId, EncounterId } from '../../data/types.ts';
import {
  deployedMembers,
  guildLevelCap,
  guildParts,
  memberActions,
  memberConditions,
  memberDef,
  memberRank,
  memberSlotsFor,
  type ArenaSettle,
  type GuildProgress,
  type MasteryUnlock,
} from '../../logic/arena.ts';
import { classNameOf, lossReasons } from '../../logic/battle.ts';
import type {
  BattleOutcome,
  BattleResult,
  FallenAlly,
  LossReason,
  LossReasonMember,
  MemberUnusedRules,
  RemainingEnemy,
} from '../../logic/battle.ts';
import type { DiveEnd, DiveFloor, DiveResult, GuildDive, LeagueRescue, RescueOutcome } from '../../logic/dive.ts';
import { levelProgress, memberLevelCap } from '../../logic/growth.ts';
import { guildDiveResult, type GuildBatchResult } from '../../logic/guildDive.ts';
import { nextGoalState, nextGoalText } from '../../logic/guild/goal.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { growLevels, homeCards, type HomeCard, type HomeTarget } from './home.ts';
import { heading } from '../parts/headings.ts';
import { reasonNode } from '../reasons.ts';
import { memberNameById, memberNameText, memberPortraitUrl } from '../members.ts';
import { faceImage } from '../parts/faces.ts';
import { makeCondition } from '../save.ts';
import { arenaPartName } from './leagues.ts';
import { memberMeta } from './roster.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The fight's four way-on buttons, moved into the result frame while it is on screen.
const FIGHT_ACTION_IDS = ['glNext', 'glAgain', 'glRebuild', 'glGuildReturn'] as const;
export type FightActionId = (typeof FIGHT_ACTION_IDS)[number];

// Which buttons a result shows and which one leads on. The other buttons are hidden and lose the main style.
export interface FightActionsModel {
  visible: FightActionId[];
  primary: FightActionId | null;
}

// The secondary buttons under a result: the next place that naturally follows. The way in is a home card's way in,
// or the home screen itself, so the result and the home read the same model. A wiped dive carries both rescue ways in
// `actions`; the fields name the rescue request as the next way on.
export type ResultNextKind = 'dungeons' | 'match' | 'rescue' | 'rescueSelf' | 'home';
export type ResultNextTarget = HomeTarget | { kind: 'home' };
export interface ResultNextModel {
  kind: ResultNextKind;
  label: string;
  target: ResultNextTarget;
  disabled?: boolean;
  reason?: string | null;
  actions?: ResultNextModel[];
}

export interface ResultNextContext {
  // The result is the guild's dive, where a wipe strands the party and everyone at the cap can go to the next match.
  dive: boolean;
  end: DiveEnd | null;
  // A match finished a league, so the board's dungeons are the way on.
  conquered: boolean;
}

// The home screen itself is the way on when nothing more natural follows.
export function homeNextModel(): ResultNextModel {
  return { kind: 'home', label: t('result.goHome'), target: { kind: 'home' } };
}

// The secondary button's place: a wiped dive goes to the rescue, a dive with everyone at the cap goes to the next
// match, and a conquest goes to the dungeons. Home answers everything else.
export function resultNextModel(arena: GuildProgress, context: ResultNextContext): ResultNextModel {
  const cards = homeCards(arena, null);
  if (context.dive && context.end === 'wipe') {
    const rescue = cards.find(card => card.kind === 'rescue');
    if (rescue?.actions) {
      const actions: ResultNextModel[] = rescue.actions.map(action => ({
        kind: action.id === 'self' ? 'rescueSelf' : 'rescue',
        label: action.go,
        target: action.target,
        disabled: action.disabled,
        reason: action.reason,
      }));
      const order = actions.find(action => action.kind === 'rescue') ?? actions[actions.length - 1]!;
      return { ...order, actions };
    }
  }
  if (context.dive && context.end !== 'wipe' && growLevels(arena).length === 0) {
    const match = cards.find(card => card.kind === 'match');
    if (match) return nextFromCard('match', match, match.target.kind === 'match' ? t('battle.next') : match.go);
  }
  if (!context.dive && context.conquered) {
    return { kind: 'dungeons', label: t('result.goDungeons'), target: { kind: 'dungeons' } };
  }
  return homeNextModel();
}

function nextFromCard(kind: ResultNextKind, card: HomeCard, label: string): ResultNextModel {
  return { kind, label, target: card.target };
}

export interface ResultHeadlineModel {
  text: string;
  tone: BattleOutcome;
}

// The result's money before and after, and the next goal as it moved or stayed.
export interface ResultProgressModel {
  money: string;
  goal: string;
}

// One loss reason as the result frame shows it: heading, one-sentence body, the optional fix and the moment in the
// battle the scene button opens.
export interface ResultLossReasonModel {
  title: string;
  body: string;
  fix: string | null;
  atSec: number;
}

// One member's work in a lost match: what it dealt, took and healed, and each rule row's hits and misses.
export interface ResultWorkRowModel {
  label: string;
  hits: number;
  misses: number;
}

export interface ResultWorkMemberModel {
  id: string;
  name: string;
  portrait: string | null;
  dealt: number;
  taken: number;
  heal: number;
  rows: ResultWorkRowModel[];
}

function lossReasonModels(result: BattleResult, members: readonly LossReasonMember[]): ResultLossReasonModel[] {
  return lossReasons(result, members).map(reason => ({
    title: lossReasonText(reason.title),
    body: lossReasonText(reason.body),
    fix: reason.fix ? lossReasonText(reason.fix) : null,
    atSec: reason.atSec,
  }));
}

function lossReasonText(text: LossReason['title']): string {
  return t(text.key, text.params);
}

function lossReasonModelsFromSaved(reasons: readonly LossReason[] | undefined): ResultLossReasonModel[] {
  if (!reasons) return [];
  return reasons.map(reason => ({
    title: lossReasonText(reason.title),
    body: lossReasonText(reason.body),
    fix: reason.fix ? lossReasonText(reason.fix) : null,
    atSec: reason.atSec,
  }));
}

function arenaLossReasonMembers(arena: GuildProgress): LossReasonMember[] {
  const parts = guildParts(arena);
  return deployedMembers(arena).map((member, at) => {
    const rank = memberRank(arena, member.id);
    return {
      id: `${member.classKind}-${at}`,
      classKind: member.classKind,
      nameKey: member.name,
      conditions: memberConditions(parts, member, rank),
      actions: memberActions(parts, member, rank),
    };
  });
}

// The row's condition as the builder names it, including the value a valued condition carries.
function conditionText(when: GambitCondition): string {
  switch (when.kind) {
    case 'enemyCountAtLeast':
      return t('condition.enemyCountValue', { n: when.count });
    case 'enemyWeakTo':
      return t('condition.enemyWeakToValue', { element: t(`element.${when.element}`) });
    case 'allyHpBelow':
      return t('condition.allyHpBelowValue', { pct: when.pct });
    case 'selfHpBelow':
      return t('condition.selfHpBelowValue', { pct: when.pct });
    default:
      return t(`condition.${when.kind}`);
  }
}

function arenaWorkModel(arena: GuildProgress, result: BattleResult): ResultWorkMemberModel[] {
  const events = result.history?.events ?? [];
  return deployedMembers(arena).map((member, at) => {
    const battleId = `${member.classKind}-${at}`;
    const rules = arena.rules[member.id] ?? [];
    const hits = rules.map(() => 0);
    const misses = rules.map(() => 0);
    let dealt = 0;
    let taken = 0;
    let heal = 0;
    for (const event of events) {
      if (event.actorSide === 'ally') {
        if (event.actorId !== battleId) continue;
        for (const target of event.targets) {
          dealt += target.damage;
          heal += target.heal;
        }
        if (event.rule !== null && event.rule >= 0 && event.rule < rules.length) {
          if (event.targets.length === 0) misses[event.rule]++;
          else hits[event.rule]++;
        }
      } else {
        for (const target of event.targets) if (target.id === battleId) taken += target.damage;
      }
    }
    return {
      id: member.id,
      name: memberNameText(member),
      portrait: memberPortraitUrl(member),
      dealt,
      taken,
      heal,
      rows: rules.map((rule, index) => ({
        label: t('result.workRow', {
          n: index + 1,
          condition: conditionText(rule.when),
          action: t(`action.${rule.then}`),
        }),
        hits: hits[index] ?? 0,
        misses: misses[index] ?? 0,
      })),
    };
  });
}

// The heading of the first loss reason, kept on the build screen after "fix the plan" opens it.
let firstLossReasonTitle: string | null = null;

export function resultLossReasonTitle(): string | null {
  return firstLossReasonTitle;
}

export function clearResultLossReason(): void {
  firstLossReasonTitle = null;
}

function setFirstLossReason(title: string | null): void {
  firstLossReasonTitle = title;
}

function resultProgressModel(
  beforeMoney: number,
  afterMoney: number,
  before: GuildProgress,
  after: GuildProgress,
): ResultProgressModel {
  return {
    money: t('result.moneyChange', { before: beforeMoney, after: afterMoney }),
    goal: resultGoalLine(before, after),
  };
}

function resultGoalLine(before: GuildProgress, after: GuildProgress): string {
  const beforeGoal = nextGoalState(before);
  const afterGoal = nextGoalState(after);
  if (beforeGoal.kind === 'league' && afterGoal.kind === 'league' && beforeGoal.league.id === afterGoal.league.id) {
    if (afterGoal.remaining < beforeGoal.remaining) {
      return t('result.goalLeagueMove', {
        league: t(`league.${afterGoal.league.id}`),
        before: beforeGoal.remaining,
        after: afterGoal.remaining,
      });
    }
    return t('result.goalUnchanged', { goal: nextGoalText(afterGoal) });
  }
  if (beforeGoal.kind === 'record' && afterGoal.kind === 'record' && beforeGoal.dungeon === afterGoal.dungeon) {
    if (afterGoal.deepest > beforeGoal.deepest) {
      return t('result.goalRecordMove', {
        dungeon: t(`dungeon.${afterGoal.dungeon}`),
        before: beforeGoal.deepest,
        after: afterGoal.deepest,
      });
    }
    return t('result.goalUnchanged', { goal: nextGoalText(afterGoal) });
  }
  const beforeText = nextGoalText(beforeGoal);
  const afterText = nextGoalText(afterGoal);
  if (beforeText === afterText) return t('result.goalUnchanged', { goal: afterText });
  return t('result.goalMove', { before: beforeText, after: afterText });
}

// The battle result's words: the headline, the encounter's name and the time and the two sides' remaining HP.
export interface BattleResultModel {
  headline: ResultHeadlineModel;
  match: string;
  facts: string[];
  report: ResultReportModel | null;
  progress: ResultProgressModel | null;
  next: ResultNextModel;
}

export function resultHeadlineModel(outcome: BattleOutcome): ResultHeadlineModel {
  return { text: t(`result.${outcome}`), tone: outcome };
}

// A dive's headline keeps the battle's three tones: a clear is a win, a wipe a loss, a return a draw.
export function diveHeadlineModel(end: DiveEnd): ResultHeadlineModel {
  return {
    text: t(`dive.end.${end}`),
    tone: end === 'clear' ? 'win' : end === 'wipe' ? 'lose' : 'draw',
  };
}

// The battle's two facts, as the result frame shows them.
export function resultFactsModel(result: BattleResult): string[] {
  return [
    t('result.time', { sec: result.sec.toFixed(1) }),
    t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) }),
  ];
}

// The report's lines for a loss: the first ally to fall, the enemies still standing and every row that never moved,
// as plain statements. It also carries the battle slot index of the first member with an unused row, so Rebuild can
// open that member's rules.
export interface ResultReportModel {
  firstFallen: string | null;
  remainingEnemies: string | null;
  unusedRules: string[];
  unusedMemberIndex: number | null;
}

export interface ResultReportInput {
  firstFallen: FallenAlly | null;
  unusedRules: readonly MemberUnusedRules[];
  remainingEnemies?: readonly RemainingEnemy[];
}

export function resultReportModel(input: ResultReportInput): ResultReportModel | null {
  const firstFallen = input.firstFallen ? firstFallenLine(input.firstFallen) : null;
  const remainingEnemies = remainingEnemiesLine(input.remainingEnemies ?? []);
  const unusedRules: string[] = [];
  for (const member of input.unusedRules) {
    const className = classNameOf(member.id);
    for (const rule of member.rules) {
      unusedRules.push(
        className
          ? t('result.unusedRule', { className, row: rule.row })
          : t('result.unusedRulePlain', { row: rule.row }),
      );
    }
  }
  if (firstFallen === null && remainingEnemies === null && unusedRules.length === 0) return null;
  return {
    firstFallen,
    remainingEnemies,
    unusedRules,
    unusedMemberIndex: unusedMemberIndex(input.unusedRules),
  };
}

function firstFallenLine(fallen: FallenAlly): string {
  const className = classNameOf(fallen.id);
  const row = t(`row.${fallen.row}`);
  return className ? t('result.firstFallen', { className, row }) : t('result.firstFallenPlain', { row });
}

function remainingEnemiesLine(enemies: readonly RemainingEnemy[]): string | null {
  if (enemies.length === 0) return null;
  const join = t('result.listJoin');
  const parts = enemies.map(enemy => {
    const name = t(`enemy.${enemy.kind}`);
    const traits = enemy.traits.map(trait => t(`trait.${trait}`)).join(join);
    return traits
      ? t('result.remainingEnemyTraits', { name, n: enemy.count, traits })
      : t('result.remainingEnemy', { name, n: enemy.count });
  });
  return t('result.remainingEnemies', { enemies: parts.join(join) });
}

// The battle's ids end with the party slot index (`archer-1`), the same order the build screen lists its members in.
function unusedMemberIndex(groups: readonly MemberUnusedRules[]): number | null {
  const group = groups.find(member => member.rules.length > 0);
  if (!group || !classNameOf(group.id)) return null;
  const at = Number(group.id.slice(group.id.lastIndexOf('-') + 1));
  return Number.isInteger(at) && at >= 0 ? at : null;
}

// A wiped dive's report: the first ally to fall on its last (wiped) floor, and the rows unused on every floor.
function diveReportModel(result: DiveResult): ResultReportModel | null {
  if (result.end !== 'wipe') return null;
  const wipeFloor = result.floors[result.floors.length - 1];
  return resultReportModel({ firstFallen: wipeFloor?.firstFallen ?? null, unusedRules: result.unusedRules });
}

export function battleResultModel(result: BattleResult, encounter: EncounterId): BattleResultModel {
  return {
    headline: resultHeadlineModel(result.outcome),
    match: t(`encounter.${encounter}`),
    facts: resultFactsModel(result),
    report: result.outcome === 'lose' ? resultReportModel(result) : null,
    progress: null,
    next: homeNextModel(),
  };
}

export interface ConquestMemberModel {
  name: string;
  meta: string;
  portrait: string | null;
}

// The conquest's frame: the member it brought, the seat it opened, the cap it raised and one short line per skill,
// slot or stat gain.
export interface ConquestModel {
  title: string;
  members: ConquestMemberModel[];
  seats: string | null;
  capLine: string | null;
  unlockLines: string[];
}

export function conquestModel(
  arena: GuildProgress,
  members: readonly GuildMember[],
  alwaysRewards: readonly ArenaPart[],
  unlocks: readonly MasteryUnlock[],
  conquered: number,
): ConquestModel {
  const seats = alwaysRewards.reduce((sum, part) => (part.kind === 'seats' ? sum + part.seats : sum), 0);
  const capAfter = guildLevelCap(arena.conquered.length);
  const capBefore = guildLevelCap(Math.max(0, arena.conquered.length - conquered));
  return {
    title: t('guild.conquest.title'),
    members: members.map(member => ({
      name: memberNameText(member),
      meta: memberMeta(arena, member),
      portrait: memberPortraitUrl(member),
    })),
    seats: seats > 0 ? t('guild.conquest.seats', { n: seats }) : null,
    capLine: capAfter > capBefore ? t('guild.capRise', { before: capBefore, after: capAfter }) : null,
    unlockLines: masteryUnlockLines(arena, unlocks),
  };
}

// What the conquest's new rank opened: the learned skills in one line, the rule slots and stat gain every member gets
// in one "all" line, and a line for each gain that only some members get. There is no explanation.
export function masteryUnlockLines(arena: GuildProgress, unlocks: readonly MasteryUnlock[]): string[] {
  const lines: string[] = [];
  const skills: string[] = [];
  const everyone = unlocks.length === arena.roster.length;
  const first = unlocks[0];
  const uniformSlots =
    everyone && first !== undefined && first.slots > 0 && unlocks.every(unlock => unlock.slots === first.slots);
  const uniformStat =
    everyone &&
    first !== undefined &&
    first.statGain > 0 &&
    unlocks.every(unlock => unlock.statGain === first.statGain);
  const allGains: string[] = [];
  for (const unlock of unlocks) {
    const name = memberNameText(unlock.member);
    if (unlock.actions.length > 0) {
      const actions = unlock.actions.map(action => t(`action.${action}`)).join(t('guild.conquest.actionSep'));
      skills.push(t('guild.conquest.learned', { name, action: actions }));
    }
    if (uniformSlots) continue;
    if (unlock.slots > 0) {
      const after = memberSlotsFor(guildParts(arena), unlock.member, unlock.rank);
      lines.push(unlockLine(name, t('guild.conquest.slots', { before: after - unlock.slots, after })));
    }
  }
  if (uniformSlots && first) allGains.push(t('guild.conquest.slotsGain', { n: first.slots }));
  if (uniformStat && first) allGains.push(t('guild.conquest.stat', { pct: Math.round(first.statGain * 100) }));
  const head: string[] = [];
  if (allGains.length > 0) {
    head.push(unlockLine(t('guild.conquest.all'), allGains.join(t('guild.conquest.sep'))));
  }
  if (skills.length > 0) {
    head.push(t('guild.conquest.newSkills', { list: skills.join(t('guild.conquest.skillSep')) }));
  }
  if (!uniformStat) {
    for (const unlock of unlocks) {
      if (unlock.statGain > 0) {
        const name = memberNameText(unlock.member);
        lines.push(unlockLine(name, t('guild.conquest.stat', { pct: Math.round(unlock.statGain * 100) })));
      }
    }
  }
  return [...head, ...lines];
}

function unlockLine(name: string, text: string): string {
  return t('guild.conquest.unlock', { name, text });
}

// One part a first win added: its kind, its name, what it does, and a rule that shows how to use it.
export interface RewardPartModel {
  kind: string;
  name: string;
  description: string | null;
  example: string;
  index: number;
  exampleAt: ArenaExample;
}

export interface RewardModel {
  title: string;
  parts: RewardPartModel[];
}

export function rewardModel(parts: readonly ArenaPart[], opponentCount: number): RewardModel {
  return {
    title: t('arena.reveal.title'),
    parts: parts.map((part, index) => ({
      kind: arenaPartKind(part),
      name: arenaPartName(part),
      description: arenaPartDescription(part, opponentCount),
      example: t('arena.reveal.example', {
        className: t(`class.${part.example.classKind}`),
        when: t(`condition.${part.example.condition}`),
        then: t(`action.${part.example.action}`),
      }),
      index,
      exampleAt: part.example,
    })),
  };
}

// The reward's skills also get their explanation, so a match says what its prize does before the fight.
export function arenaPartDescription(part: ArenaPart, opponentCount = 0): string | null {
  if (part.kind === 'condition') {
    const condition = makeCondition(part.condition, { kind: 'nearestEnemy' });
    return describeCondition(condition);
  }
  if (part.kind === 'action') return describeAction(part.action, opponentCount || undefined);
  return null;
}

// The reveal names a part's kind apart from its name, so "an ally" does not read as "Ally: swordsman".
function arenaPartKind(part: ArenaPart): string {
  return t(`arena.partKind.${part.kind}`);
}

// The sound the reward's frame schedules: the conquest jingle and the companions, then the new skills.
export interface ArenaResultSound {
  conquered: boolean;
  recruited: number;
  unlocks: number;
  rewards: number;
}

// One member's experience after a won match: the band before and after it, the experience gained, and the level word
// it reached or the cap word when it can take no more.
export interface ArenaExpRowModel {
  id: string;
  name: string;
  gained: number;
  beforeRatio: number;
  afterRatio: number;
  level: string | null;
  capped: boolean;
}

// What a won match changed: each member's experience, and the money and materials only when they increased.
export interface ArenaGainModel {
  title: string;
  exp: ArenaExpRowModel[];
  money: string | null;
  materials: string | null;
}

// The league match's result: the battle's words, the next match, the win's changes, the conquest and the parts the win
// added.
export interface ArenaResultModel {
  headline: ResultHeadlineModel;
  match: string;
  facts: string[];
  report: ResultReportModel | null;
  enemyLeft: string | null;
  reasons: ResultLossReasonModel[];
  work: ResultWorkMemberModel[];
  progress: ResultProgressModel;
  gains: ArenaGainModel | null;
  conquest: ConquestModel | null;
  reward: RewardModel | null;
  notes: string[];
  actions: FightActionsModel;
  next: ResultNextModel;
  trial: string | null;
  jingle: JingleKind | null;
  sound: ArenaResultSound;
}

export interface ArenaResultInput {
  arena: GuildProgress;
  result: BattleResult;
  settle: ArenaSettle;
  // The match the result shows and the open match the win leads to, if any.
  match: ArenaMatch | null;
  nextMatch: ArenaMatch | null;
  // How many opponents the build shows, for a skill's explanation.
  opponentCount: number;
}

// The experience band a level progress stands at, from 0 for a fresh level to 1 for a full one or a capped member.
function expBandRatio(progress: { atCap: boolean; into: number; need: number }): number {
  if (progress.atCap) return 1;
  return progress.need > 0 ? Math.max(0, Math.min(1, progress.into / progress.need)) : 1;
}

// The win's changes from the settle's before and after numbers: each fighting member's experience band and level word,
// and the money and materials rows only when they grew.
export function arenaGainsModel(arena: GuildProgress, settle: ArenaSettle): ArenaGainModel | null {
  if (!settle.won) return null;
  const exp = settle.expChanges.map(change => {
    const cap = memberLevelCap(arena.conquered.length, change.id, memberDef(arena, change.id));
    const before = levelProgress(change.before, cap);
    const after = levelProgress(change.after, cap);
    const gained = Math.max(0, Math.floor(change.after) - Math.floor(change.before));
    const capped = after.atCap;
    return {
      id: change.id,
      name: memberNameById(arena, change.id),
      gained,
      // A member who is already at its cap shows a full band even when no experience went in.
      beforeRatio: capped && gained === 0 ? 1 : expBandRatio(before),
      afterRatio: capped ? 1 : expBandRatio(after),
      level: capped
        ? t('guild.capReached')
        : after.level > before.level
          ? t('guild.levelUp', { before: before.level, after: after.level })
          : null,
      capped,
    };
  });
  return {
    title: t('dive.expTitle'),
    exp,
    money: settle.moneyGained > 0 ? t('result.moneyGain', { n: settle.moneyGained }) : null,
    materials: settle.materialsGained > 0 ? t('result.materialsGain', { n: settle.materialsGained }) : null,
  };
}

export function arenaResultModel(input: ArenaResultInput): ArenaResultModel {
  const facts = resultFactsModel(input.result);
  if (input.nextMatch) facts.push(t('arena.nextMatch', { match: t(`arena.match.${input.nextMatch.id}`) }));
  const capRaised =
    guildLevelCap(input.arena.conquered.length) >
    guildLevelCap(Math.max(0, input.arena.conquered.length - input.settle.conquered.length));
  const conquest =
    input.settle.recruited.length || input.settle.alwaysRewards.length || capRaised
      ? conquestModel(
          input.arena,
          input.settle.recruited,
          input.settle.alwaysRewards,
          input.settle.masteryUnlocks,
          input.settle.conquered.length,
        )
      : null;
  const reward = input.settle.rewards.length ? rewardModel(input.settle.rewards, input.opponentCount) : null;
  const notes: string[] = [];
  // A win that advanced is the match's first win, so the words follow the progress before this settle. Any other win
  // is a replay, and only a match that carries a reward can say the reward was already taken.
  if (input.settle.won) {
    if (!input.settle.advanced) {
      notes.push(t('arena.replayWon'));
      if (input.match && input.match.reward.length > 0) notes.push(t('arena.replayRewardTaken'));
    }
  } else {
    notes.push(t('arena.loseHint'));
  }
  // Name each league the win finished under the reward frame.
  for (const league of input.settle.conquered) {
    notes.push(t('guild.conqueredLine', { league: t(`league.${league.id}`) }));
  }
  const beforeArena: GuildProgress = {
    ...input.arena,
    cleared: input.settle.advanced ? Math.max(0, input.arena.cleared - 1) : input.arena.cleared,
    conquered: input.arena.conquered.slice(
      0,
      Math.max(0, input.arena.conquered.length - input.settle.conquered.length),
    ),
  };
  const lose = input.result.outcome === 'lose';
  const reasons = lose ? lossReasonModels(input.result, arenaLossReasonMembers(input.arena)) : [];
  return {
    headline: resultHeadlineModel(input.result.outcome),
    match: input.match ? t(`arena.match.${input.match.id}`) : '',
    facts,
    report: lose ? resultReportModel(input.result) : null,
    enemyLeft: lose ? t('result.enemyLeft', { pct: pct(input.result.enemyHpRatio) }) : null,
    reasons,
    work: lose ? arenaWorkModel(input.arena, input.result) : [],
    progress: resultProgressModel(
      input.arena.money - input.settle.moneyGained,
      input.arena.money,
      beforeArena,
      input.arena,
    ),
    gains: arenaGainsModel(input.arena, input.settle),
    conquest,
    reward,
    notes,
    actions: arenaActionsModel(input.settle, input.nextMatch !== null),
    next: resultNextModel(input.arena, { dive: false, end: null, conquered: input.settle.conquered.length > 0 }),
    trial: input.result.outcome === 'lose' ? t('arena.trialRate') : null,
    jingle:
      input.settle.conquered.length > 0
        ? 'conquest'
        : input.result.outcome === 'win'
          ? 'win'
          : input.result.outcome === 'lose'
            ? 'lose'
            : null,
    sound: {
      conquered: input.settle.conquered.length > 0,
      recruited: input.settle.recruited.length,
      unlocks: input.settle.masteryUnlocks.length,
      rewards: input.settle.rewards.length,
    },
  };
}

// The result picks the main way on: the next match, a rebuild after a loss, or the guild after a conquest.
export function arenaActionsModel(settle: ArenaSettle, hasNext: boolean): FightActionsModel {
  if (!settle.won) return { visible: ['glAgain', 'glRebuild'], primary: 'glRebuild' };
  if (settle.conquered.length > 0 || !hasNext) {
    return { visible: ['glGuildReturn'], primary: 'glGuildReturn' };
  }
  return { visible: ['glAgain', 'glNext'], primary: 'glNext' };
}

// One row of the dive's floors: the floor and its encounter, its remaining HP as a bar and a number.
export interface DiveFloorRowModel {
  label: string;
  hp: string;
  width: string;
}

export function diveFloorRows(floors: readonly DiveFloor[]): DiveFloorRowModel[] {
  return floors.map(floor => ({
    label: t('dive.floorRow', { n: floor.floor, name: t(`encounter.${floor.encounter}`) }),
    hp: pct(floor.hpRatio),
    width: `${Math.max(0, Math.min(1, floor.hpRatio)) * 100}%`,
  }));
}

// The trial dive's result: how it ended, the depth and reward, and each floor's remaining HP.
export interface DiveResultModel {
  end: DiveEnd;
  headline: ResultHeadlineModel;
  match: string;
  facts: string[];
  report: ResultReportModel | null;
  reasons: ResultLossReasonModel[];
  progress: ResultProgressModel | null;
  floorsTitle: string | null;
  floors: DiveFloorRowModel[];
  actions: FightActionsModel;
  next: ResultNextModel;
  jingle: JingleKind | null;
}

export function diveResultModel(result: DiveResult, dungeon: DungeonId, arena?: GuildProgress): DiveResultModel {
  return {
    end: result.end,
    headline: diveHeadlineModel(result.end),
    match: t(`dungeon.${dungeon}`),
    facts: [t('dive.depth', { n: result.depth }), t('dive.reward', { exp: result.exp, money: result.money })],
    report: diveReportModel(result),
    reasons: [],
    progress: arena ? resultProgressModel(arena.money, arena.money, arena, arena) : null,
    floorsTitle: result.floors.length ? t('dive.floorsTitle') : null,
    floors: diveFloorRows(result.floors),
    actions: { visible: ['glAgain', 'glRebuild'], primary: 'glAgain' },
    next: homeNextModel(),
    jingle: result.end === 'clear' ? 'win' : null,
  };
}

export interface DiveExpShareModel {
  name: string;
  exp: number;
  level: string | null;
  capped: boolean;
}

// The guild dive's result: the same floors, plus the materials, the experience each member brought home, the level it
// raised, the stranded floor after a wipe, and the league's rescue when the guild had nobody left to send.
export interface BossVictoryModel {
  title: string;
  reward: string;
  unlock: string | null;
}

export interface GuildDiveResultModel extends DiveResultModel {
  progress: ResultProgressModel;
  boss: BossVictoryModel | null;
  record: string | null;
  wear: string | null;
  leftBehind: string | null;
  expTitle: string | null;
  expShares: DiveExpShareModel[];
  stranded: string | null;
  rescue: string | null;
  rescuedSafe: string | null;
  rescuedDowned: string | null;
}

export function guildDiveResultModel(arena: GuildProgress, dive: GuildDive): GuildDiveResultModel {
  const result = guildDiveResult(arena, dive);
  const shares = diveExpShares(dive);
  const rescue = dive.leagueRescue ?? null;
  const rescued = rescuedMembers(dive, rescue);
  const firstBoss = dive.firstBoss ?? null;
  const boss: BossVictoryModel | null = firstBoss
    ? {
        title: t('boss.defeated', { name: t(`enemy.${BOSSES[firstBoss].enemy}`) }),
        reward: t('boss.firstReward', {
          money: BOSSES[firstBoss].first.money,
          materials: BOSSES[firstBoss].first.materials,
        }),
        unlock: bossUnlockLine(firstBoss),
      }
    : null;
  const depthRecord = dive.depthRecord ?? null;
  const record = depthRecord
    ? t(depthRecord.cleared ? 'dive.recordUpdateClear' : 'dive.recordUpdate', {
        dungeon: t(`dungeon.${dive.dungeon}`),
        before: depthRecord.before,
        after: depthRecord.after,
      })
    : null;
  return {
    end: result.end,
    headline: diveHeadlineModel(result.end),
    match: t(`dungeon.${dive.dungeon}`),
    facts: [
      t('dive.depth', { n: result.depth }),
      t('dive.money', { n: result.money }),
      t('dive.materials', { n: result.materials }),
    ],
    report: diveReportModel(result),
    reasons: lossReasonModelsFromSaved(dive.lossReasons),
    progress: resultProgressModel(
      arena.money - dive.money + (rescue ? rescue.cost : 0),
      arena.money,
      arenaBeforeDive(arena, dive),
      arena,
    ),
    floorsTitle: result.floors.length ? t('dive.floorsTitle') : null,
    floors: diveFloorRows(result.floors),
    actions: { visible: ['glGuildReturn'], primary: 'glGuildReturn' },
    next: resultNextModel(arena, { dive: true, end: result.end, conquered: false }),
    jingle: result.end === 'clear' ? 'win' : null,
    boss,
    record,
    wear:
      result.end !== 'wipe' && dive.wearCut
        ? t('dive.wearCut', { money: dive.wearCut.money, materials: dive.wearCut.materials })
        : null,
    leftBehind:
      result.end !== 'wipe' && dive.carryOverflow
        ? t('dive.carryOverflow', {
            money: dive.carryOverflow.money,
            materials: dive.carryOverflow.materials,
          })
        : null,
    expTitle: shares.some(share => share.exp > 0) ? t('dive.expTitle') : null,
    expShares: shares.map(share => diveExpShare(arena, dive, share)),
    stranded:
      result.end === 'wipe' && !rescue
        ? t('dive.strandedNote', { floorText: dungeonFloorText(dive.dungeon, dive.floorIndex + 1) })
        : null,
    rescue: rescue ? rescueLine(rescue) : null,
    rescuedSafe: rescued.safe.length > 0 ? rescuedLine('dive.rescuedSafe', rescued.safe) : null,
    rescuedDowned: rescued.downed.length > 0 ? rescuedLine('dive.rescuedDowned', rescued.downed) : null,
  };
}

// The guild as it stood before this dive settled: its first boss is not defeated yet and its depth record is the one
// the dive broke.
function arenaBeforeDive(arena: GuildProgress, dive: GuildDive): GuildProgress {
  const before = dive.firstBoss ? { ...arena, bosses: arena.bosses.filter(id => id !== dive.firstBoss) } : arena;
  const depthRecord = dive.depthRecord;
  if (!depthRecord) return before;
  const current = before.dungeonRecords[dive.dungeon];
  return {
    ...before,
    dungeonRecords: {
      ...before.dungeonRecords,
      [dive.dungeon]: {
        deepest: depthRecord.before,
        clears: Math.max(0, (current?.clears ?? 0) - (depthRecord.cleared ? 1 : 0)),
      },
    },
  };
}

// The league the defeated boss opens, when the boss stands as a league's gate.
function bossUnlockLine(boss: BossId): string | null {
  const league = LEAGUES.find(item => item.bossGate === boss);
  return league ? t('boss.leagueUnlocked', { league: t(`league.${league.id}`) }) : null;
}

// The members a dive brought home from a wreck: the ones it rescued on its way and the ones the league fetched.
function rescuedMembers(dive: GuildDive, rescue: LeagueRescue | null): RescueOutcome {
  const rescued: string[] = [];
  const safe: string[] = [];
  const downed: string[] = [];
  const outcomes: RescueOutcome[] = [];
  if (dive.rescued) outcomes.push(dive.rescued);
  if (rescue) outcomes.push({ rescued: rescue.rescued, safe: rescue.safe, downed: rescue.downed });
  for (const outcome of outcomes) {
    for (const id of outcome.rescued) if (!rescued.includes(id)) rescued.push(id);
    for (const id of outcome.safe) if (!safe.includes(id)) safe.push(id);
    for (const id of outcome.downed) if (!downed.includes(id)) downed.push(id);
  }
  return { rescued, safe, downed };
}

// One line naming the members a rescue brought home in one state.
function rescuedLine(key: string, ids: readonly string[]): string {
  return t(key, { names: ids.map(id => t(`member.${id}`)).join(t('list.sep')) });
}

// The league's line: what the rescue charged, or the debt it left when the guild could not pay.
function rescueLine(rescue: LeagueRescue): string {
  return rescue.debt > 0 ? t('dive.leagueRescueDebt', { n: rescue.debt }) : t('dive.leagueRescue', { n: rescue.cost });
}

// One member's experience row: a level-up names the levels before and after it, and a member at its cap takes no more.
function diveExpShare(arena: GuildProgress, dive: GuildDive, share: { id: string; exp: number }): DiveExpShareModel {
  const after = levelProgress(
    arena.memberExp[share.id] ?? 0,
    memberLevelCap(arena.conquered.length, share.id, memberDef(arena, share.id)),
  );
  const before = dive.levelsBefore?.[share.id] ?? after.level;
  return {
    name: `${memberNameById(arena, share.id)} `,
    exp: share.exp,
    level: after.atCap
      ? t('guild.capReached')
      : after.level > before
        ? t('guild.levelUp', { before, after: after.level })
        : null,
    capped: after.atCap,
  };
}

// The experience each member carried home. The settle writes the amount; a dive without one pays nothing.
export function diveExpShares(dive: GuildDive): { id: string; exp: number }[] {
  return dive.members.map(member => ({ id: member.id, exp: dive.expShares?.[member.id] ?? 0 }));
}

// One party's line in the batch's result: how it ended, how deep it went, what it carried home and where a wipe left it.
export interface BatchDiveRowModel {
  party: string;
  end: string;
  tone: 'win' | 'lose' | 'draw';
  depth: string;
  exp: string;
  reward: string;
  stranded: string;
  isStranded: boolean;
}

// The batch's one result: a line for each party and the totals under them.
export interface BatchDiveResultModel {
  headline: ResultHeadlineModel;
  count: string;
  head: string[];
  rows: BatchDiveRowModel[];
  totalLabel: string;
  totals: string[];
  wear: string | null;
  leftBehind: string | null;
  strandedCount: number;
}

export function batchDiveResultModel(batch: GuildBatchResult): BatchDiveResultModel {
  const rows = batch.parties.map((party, index) => ({
    party: t('guild.divePartyName', { n: index + 1 }),
    end: t(`dive.end.${party.end}`),
    tone: party.end === 'clear' ? ('win' as const) : party.end === 'wipe' ? ('lose' as const) : ('draw' as const),
    depth: t('dive.depth', { n: party.depth }),
    exp: String(party.exp),
    reward: t('result.batchTotalReward', { money: party.money, materials: party.materials }),
    stranded:
      party.stranded === null
        ? t('result.batchNone')
        : t('guild.rescuePlace', { floorText: dungeonFloorText(party.dungeon, party.stranded) }),
    isStranded: party.stranded !== null,
  }));
  const anyClear = batch.parties.some(party => party.end === 'clear');
  const cut = batch.parties.reduce(
    (sum, party) => ({
      money: sum.money + (party.wearCut?.money ?? 0),
      materials: sum.materials + (party.wearCut?.materials ?? 0),
    }),
    { money: 0, materials: 0 },
  );
  const left = batch.parties.reduce(
    (sum, party) => ({
      money: sum.money + (party.carryOverflow?.money ?? 0),
      materials: sum.materials + (party.carryOverflow?.materials ?? 0),
    }),
    { money: 0, materials: 0 },
  );
  return {
    headline: { text: t('dive.resultTitle'), tone: anyClear ? 'win' : 'draw' },
    count: t('result.batchCount', { n: batch.parties.length }),
    head: [
      t('result.batchParty'),
      t('result.batchEnd'),
      t('result.batchDepth'),
      t('result.batchExp'),
      t('result.batchReward'),
      t('result.batchStranded'),
    ],
    rows,
    totalLabel: t('result.batchTotal'),
    totals: [
      t('result.batchTotalExp', { n: batch.totals.exp }),
      t('result.batchTotalReward', { money: batch.totals.money, materials: batch.totals.materials }),
      t('result.batchTotalStranded', { n: batch.totals.stranded }),
    ],
    wear: cut.money > 0 || cut.materials > 0 ? t('dive.wearCut', { money: cut.money, materials: cut.materials }) : null,
    leftBehind:
      left.money > 0 || left.materials > 0
        ? t('dive.carryOverflow', { money: left.money, materials: left.materials })
        : null,
    strandedCount: batch.totals.stranded,
  };
}

// The result frame's music: a jingle plays over the screen's song, and the frame ducks the song while it covers the
// stage. The page keeps the jingle's timer, so it says here whether a jingle already holds the music down.
export interface ResultAudio {
  jinglePlaying(): boolean;
  playJingle(kind: JingleKind): void;
}

let resultAudio: ResultAudio = { jinglePlaying: () => false, playJingle: () => {} };

export function setResultAudio(audio: ResultAudio): void {
  resultAudio = audio;
}

// The examples of the parts the last first win showed, in the order the reveal panel draws them.
let revealExamples: ArenaExample[] = [];
// The member whose rules the result's Rebuild button opens, by party order; null when no row went unused.
let rebuildMemberIndex: number | null = null;
// The result frame the last battle or dive left, so the small button can open it again after a close.
let lastResultBox: HTMLElement | null = null;

export function resultRebuildMemberIndex(): number | null {
  return rebuildMemberIndex;
}

export function resultFrameOpen(): boolean {
  return !$('glResult').hidden || !$('glDiveResult').hidden;
}

// A jingle ended: bring the song back, still down while the result frame covers the stage.
export function restoreResultMusic(): void {
  musicVolume(resultFrameOpen() ? MUSIC_TUNE.resultDuck : 1);
}

// The result frame is up: the way-on buttons move under it and the frame sits over the stage.
function openResultFrame(box: HTMLElement): void {
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
}

// The frame's close leaves the stage and the log visible; the small button can open the same frame again.
export function closeResultFrame(box: HTMLElement): void {
  if (box.hidden) return;
  box.hidden = true;
  lastResultBox = box;
  $('glResultReopen').hidden = false;
  duckResultMusic(false);
  updateStageFilm();
}

export function reopenResultFrame(): void {
  const box = lastResultBox;
  if (!box || box.childElementCount === 0) return;
  box.hidden = false;
  $('glResultReopen').hidden = true;
  duckResultMusic(true);
  updateStageFilm();
}

// Clear a result frame and forget it: the next battle hides the last frame and opens onto the stage.
export function hideResultFrame(box: HTMLElement): void {
  restoreFightActions();
  lastResultBox = null;
  $('glResultReopen').hidden = true;
  duckResultMusic(false);
  box.classList.remove('batch-result');
  box.hidden = true;
  box.replaceChildren();
  updateStageFilm();
}

export function updateStageFilm(): void {
  $('glStageFilm').hidden = $('glResult').hidden && $('glDiveResult').hidden;
}

// Before a result, the fight offers its ways on: a match and the trial keep "Again" and "Rebuild", and the guild's dive
// offers neither. The result then swaps in its own buttons.
export function prepareFightActions(replayable = true): void {
  $('glNext').hidden = true;
  $('glGuildReturn').hidden = true;
  $('glAgain').hidden = !replayable;
  $('glRebuild').hidden = !replayable;
  $('glResultReopen').hidden = true;
  for (const id of FIGHT_ACTION_IDS) {
    $<HTMLButtonElement>(id).classList.remove('primary');
  }
}

// The fight's way-on buttons stay in the top band until a result moves them under the result frame.
export function restoreFightActions(): void {
  const controls = document.querySelector<HTMLElement>('#glTopFightControls');
  if (!controls) return;
  const batch = $('glBatch');
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (button.parentElement !== controls) controls.insertBefore(button, batch);
  }
}

function applyFightActions(model: FightActionsModel): void {
  for (const id of FIGHT_ACTION_IDS) $(id).hidden = !model.visible.includes(id);
  if (model.primary) $<HTMLButtonElement>(model.primary).classList.add('primary');
}

function resultActions(next: ResultNextModel, trial: string | null = null): HTMLElement {
  const row = document.createElement('div');
  row.className = 'result-actions';
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (!button.hidden) row.append(button);
  }
  for (const action of next.actions ?? [next]) row.append(resultNextButton(action));
  if (trial) row.append(resultTrialButton(trial));
  return row;
}

function resultTrialButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gl-btn result-next';
  button.dataset.resultTrial = '';
  button.textContent = label;
  return button;
}

// The secondary way on: the same way in a home card carries, so the click goes through the home's own walk. A disabled
// way carries its reason under the button.
function resultNextButton(next: ResultNextModel): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'result-next-action';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gl-btn result-next';
  button.dataset.resultNext = next.kind;
  button.dataset.homeGo = next.target.kind;
  if (next.target.kind === 'dungeon') {
    button.dataset.homeDungeon = next.target.dungeon;
    if (next.target.rescueFloor !== undefined) button.dataset.homeRescue = String(next.target.rescueFloor);
  }
  if (next.target.kind === 'match') {
    button.dataset.homeLeague = next.target.league;
    button.dataset.homeMatch = String(next.target.match);
  }
  button.disabled = next.disabled ?? false;
  button.textContent = next.label;
  wrap.append(button);
  const reason = reasonNode(next.reason);
  if (reason) wrap.append(reason);
  return wrap;
}

// The result frame keeps the headline above and the buttons below, and scrolls only this middle part when the words
// do not fit the screen's height.
function resultBody(): HTMLElement {
  const body = document.createElement('div');
  body.className = 'result-body';
  return body;
}

export function showBattleResult(model: BattleResultModel): void {
  const box = $('glResult');
  restoreFightActions();
  box.replaceChildren();
  rebuildMemberIndex = model.report?.unusedMemberIndex ?? null;
  prepareFightActions();
  box.append(resultHeadline(model.headline));
  const body = resultBody();
  body.append(resultMatchName(model.match), resultFacts(model.facts));
  if (model.report) body.append(resultReport(model.report));
  if (model.progress) body.append(resultProgress(model.progress));
  box.append(body);
  applyFightActions({ visible: ['glAgain', 'glRebuild'], primary: 'glAgain' });
  box.append(resultActions(model.next));
  box.append(resultCloseButton());
  openResultFrame(box);
  const jingle: JingleKind | null =
    model.headline.tone === 'win' ? 'win' : model.headline.tone === 'lose' ? 'lose' : null;
  playOutcomeSound(jingle);
  playResultSfx(model.headline.tone);
}

export function showArenaResult(model: ArenaResultModel): void {
  const box = $('glResult');
  setFirstLossReason(model.reasons[0]?.title ?? null);
  restoreFightActions();
  box.replaceChildren();
  revealExamples = [];
  rebuildMemberIndex = model.report?.unusedMemberIndex ?? null;
  box.append(resultHeadline(model.headline));
  const body = resultBody();
  if (model.headline.tone === 'lose') {
    if (model.enemyLeft) body.append(resultLossSummary(model.enemyLeft));
    if (model.reasons.length) body.append(resultReasons(model.reasons));
    if (model.work.length) body.append(resultWork(model.work));
    const fine: HTMLElement[] = [];
    if (model.report) fine.push(resultReport(model.report));
    fine.push(resultProgress(model.progress));
    fine.push(resultMatchName(model.match));
    fine.push(resultFacts(model.facts));
    for (const note of model.notes) fine.push(resultNote(note));
    body.append(resultFine(fine));
  } else {
    body.append(resultMatchName(model.match), resultFacts(model.facts));
    if (model.report) body.append(resultReport(model.report));
    body.append(resultProgress(model.progress));
    // A win shows what changed in the guild: each member's experience band and the money and materials it gained.
    if (model.gains) body.append(resultGains(model.gains));
    // A conquest shows the member it brought, any seat it opened, and the skills, slots and stats its new rank opened,
    // in the same frame as the new parts.
    if (model.conquest) body.append(conquestReveal(model.conquest));
    // A first win shows the parts it added, each with one way to use it.
    if (model.reward) {
      revealExamples = model.reward.parts.map(part => part.exampleAt);
      body.append(rewardReveal(model.reward));
    }
    for (const note of model.notes) body.append(resultNote(note));
  }
  box.append(body);
  prepareFightActions();
  $('glBatch').hidden = true;
  applyFightActions(model.actions);
  box.append(resultActions(model.next, model.trial));
  box.append(resultCloseButton());
  openResultFrame(box);
  growResultBands(box);
  playOutcomeSound(model.jingle);
  playResultSfx(model.headline.tone);
  playRewardSfx(model.sound);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

export function showDiveResult(model: DiveResultModel): void {
  const box = $('glDiveResult');
  restoreFightActions();
  box.replaceChildren();
  rebuildMemberIndex = model.report?.unusedMemberIndex ?? null;
  prepareFightActions();
  box.append(resultHeadline(model.headline));
  const body = resultBody();
  body.append(resultMatchName(model.match), resultFacts(model.facts));
  if (model.reasons.length) body.append(resultReasons(model.reasons));
  if (model.report) body.append(resultReport(model.report));
  if (model.progress) body.append(resultProgress(model.progress));
  if (model.floorsTitle) {
    body.append(resultNote(model.floorsTitle));
    for (const floor of model.floors) body.append(diveTraceRow(floor));
  }
  box.append(body);
  applyFightActions(model.actions);
  box.append(resultActions(model.next));
  box.append(resultCloseButton());
  openResultFrame(box);
  playOutcomeSound(model.jingle);
  playDiveEndSfx(model.end);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

export function showGuildDiveResult(model: GuildDiveResultModel): void {
  const box = $('glDiveResult');
  restoreFightActions();
  box.replaceChildren();
  rebuildMemberIndex = null;
  prepareFightActions(false);
  $('glBatch').hidden = true;
  box.append(resultHeadline(model.headline));
  if (model.boss) box.append(resultBossReveal(model.boss));
  const body = resultBody();
  body.append(resultMatchName(model.match), resultFacts(model.facts));
  if (model.reasons.length) body.append(resultReasons(model.reasons));
  if (model.report) body.append(resultReport(model.report));
  body.append(resultProgress(model.progress));
  if (model.record) body.append(resultNote(model.record));
  if (model.wear) body.append(resultNote(model.wear));
  if (model.leftBehind) body.append(resultNote(model.leftBehind));
  if (model.expTitle) {
    body.append(resultNote(model.expTitle));
    const list = document.createElement('div');
    list.className = 'dive-exp';
    for (const share of model.expShares) list.append(diveExpRow(share));
    body.append(list);
  }
  if (model.rescue) body.append(resultNote(model.rescue));
  if (model.rescuedSafe) body.append(resultNote(model.rescuedSafe));
  if (model.rescuedDowned) body.append(resultNote(model.rescuedDowned));
  if (model.stranded) body.append(resultNote(model.stranded));
  if (model.floorsTitle) {
    body.append(resultNote(model.floorsTitle));
    for (const floor of model.floors) body.append(diveTraceRow(floor));
  }
  box.append(body);
  applyFightActions(model.actions);
  box.append(resultActions(model.next));
  box.append(resultCloseButton());
  openResultFrame(box);
  playOutcomeSound(model.jingle);
  playDiveEndSfx(model.end);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

// The batch's one result: every party's line and the totals, over the watch screen's last frame. "Home" always shows;
// a batch that left members stranded also offers the rescue.
export function showGuildBatchResult(model: BatchDiveResultModel): void {
  const box = $('glDiveResult');
  restoreFightActions();
  box.replaceChildren();
  prepareFightActions(false);
  $('glBatch').hidden = true;
  box.classList.add('batch-result');
  box.append(resultHeadline(model.headline));
  const body = resultBody();
  body.append(resultMatchName(model.count));
  const table = document.createElement('div');
  table.className = 'batch-result-table';
  const head = document.createElement('div');
  head.className = 'batch-result-row batch-result-head';
  for (const text of model.head) {
    const cell = document.createElement('span');
    cell.textContent = text;
    head.append(cell);
  }
  table.append(head);
  for (const row of model.rows) table.append(batchResultRow(row));
  body.append(table);
  if (model.wear) body.append(resultNote(model.wear));
  if (model.leftBehind) body.append(resultNote(model.leftBehind));
  const total = document.createElement('div');
  total.className = 'batch-result-total';
  const label = document.createElement('span');
  label.className = 'batch-total-label';
  label.textContent = model.totalLabel;
  total.append(label);
  for (const text of model.totals) {
    const item = document.createElement('span');
    item.textContent = text;
    total.append(item);
  }
  body.append(total);
  box.append(body);
  const actions = document.createElement('div');
  actions.className = 'result-actions';
  actions.append(batchGoButton('home', 'home', t('result.goHome'), true));
  if (model.strandedCount > 0) {
    actions.append(batchGoButton('rescue', 'reception', t('result.goRescue'), false));
  }
  box.append(actions);
  openResultFrame(box);
  playOutcomeSound(model.headline.tone === 'win' ? 'win' : null);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

function batchResultRow(row: BatchDiveRowModel): HTMLElement {
  const line = document.createElement('div');
  line.className = 'batch-result-row';
  const party = document.createElement('span');
  party.className = 'batch-result-party';
  party.textContent = row.party;
  const end = document.createElement('span');
  end.className = `batch-end-${row.tone}`;
  end.textContent = row.end;
  const depth = document.createElement('span');
  depth.textContent = row.depth;
  const exp = document.createElement('span');
  exp.textContent = row.exp;
  const reward = document.createElement('span');
  reward.textContent = row.reward;
  const stranded = document.createElement('span');
  stranded.className = row.isStranded ? 'batch-result-strand' : '';
  stranded.textContent = row.stranded;
  line.append(party, end, depth, exp, reward, stranded);
  return line;
}

function batchGoButton(next: string, target: string, label: string, primary: boolean): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = primary ? 'gl-btn gl-btn-main result-next' : 'gl-btn result-next';
  button.dataset.resultNext = next;
  button.dataset.homeGo = target;
  button.textContent = label;
  return button;
}

// The example the result frame's nth "build this" button applies, or undefined after the frame changed.
export function revealExampleAt(index: number): ArenaExample | undefined {
  return revealExamples[index];
}

export function closeRewardReveal(): void {
  $('glResult').querySelector('.arena-reveal')?.remove();
  revealExamples = [];
}

// The conquest frame: the member who joins, the seat it opened, and one short line for each skill, slot and stat gain
// the new rank opened.
function conquestReveal(model: ConquestModel): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  head.append(heading(model.title, 'arena-reveal-title', 'span'));
  box.append(head);
  for (const member of model.members) box.append(memberRevealItem(member));
  if (model.seats) box.append(textLine(model.seats));
  if (model.capLine) box.append(textLine(model.capLine));
  if (model.unlockLines.length) box.append(unlockLinesBox(model.unlockLines));
  return box;
}

function memberRevealItem(member: ConquestMemberModel): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part fresh';
  const body = document.createElement('div');
  body.className = 'arena-reveal-member';
  if (member.portrait)
    body.append(faceImage({ className: 'arena-reveal-face', src: member.portrait, alt: member.name }));
  const text = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'arena-reveal-name';
  name.textContent = member.name;
  const desc = document.createElement('div');
  desc.className = 'arena-reveal-desc';
  desc.textContent = member.meta;
  text.append(name, desc);
  body.append(text);
  item.append(body);
  return item;
}

function unlockLinesBox(lines: readonly string[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'arena-reveal-lines';
  for (const line of lines) {
    const item = document.createElement('div');
    item.className = 'arena-reveal-line';
    item.textContent = line;
    box.append(item);
  }
  return box;
}

// The parts a first win added: what each one is, what it does, and a rule that shows how to use it.
function rewardReveal(model: RewardModel): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  head.append(heading(model.title, 'arena-reveal-title', 'span'));
  box.append(head);
  const grid = document.createElement('div');
  grid.className = 'arena-reveal-grid';
  for (const part of model.parts) grid.append(rewardRevealPart(part));
  box.append(grid);
  return box;
}

function rewardRevealPart(part: RewardPartModel): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part fresh';
  const name = document.createElement('div');
  name.className = 'arena-reveal-name';
  const kind = document.createElement('span');
  kind.className = 'arena-reveal-kind';
  kind.textContent = part.kind;
  const label = document.createElement('span');
  label.textContent = part.name;
  name.append(kind, label);
  item.append(name);
  if (part.description) {
    const line = document.createElement('div');
    line.className = 'arena-reveal-desc';
    line.textContent = part.description;
    item.append(line);
  }
  const example = document.createElement('div');
  example.className = 'arena-reveal-example';
  const text = document.createElement('span');
  text.textContent = part.example;
  const build = document.createElement('button');
  build.type = 'button';
  build.className = 'arena-reveal-build';
  build.dataset.buildExample = String(part.index);
  build.textContent = t('arena.reveal.build');
  example.append(text, build);
  item.append(example);
  return item;
}

function diveExpRow(share: DiveExpShareModel): HTMLElement {
  const row = document.createElement('div');
  row.className = 'dive-exp-row';
  const name = document.createElement('span');
  name.className = 'dive-exp-name';
  name.textContent = share.name;
  const amount = document.createElement('span');
  amount.className = 'dive-exp-value';
  amount.textContent = String(share.exp);
  row.append(name, amount);
  if (share.level) {
    const level = document.createElement('span');
    level.className = share.capped ? 'dive-exp-level capped' : 'dive-exp-level';
    level.textContent = share.level;
    row.append(level);
  }
  return row;
}

function diveTraceRow(floor: DiveFloorRowModel): HTMLElement {
  const row = document.createElement('div');
  row.className = 'dive-trace';
  const label = document.createElement('span');
  label.textContent = floor.label;
  const bar = document.createElement('div');
  bar.className = 'bar gl-bar gl-bar-hp hp';
  const fill = document.createElement('span');
  fill.style.width = floor.width;
  bar.append(fill);
  const text = document.createElement('span');
  text.className = 'dive-pct';
  text.textContent = floor.hp;
  row.append(label, bar, text);
  return row;
}

function resultHeadline(model: ResultHeadlineModel): HTMLElement {
  const line = document.createElement('div');
  line.className = `result-headline ${model.tone}`;
  line.textContent = model.text;
  return line;
}

function resultBossReveal(boss: BossVictoryModel): HTMLElement {
  const box = document.createElement('section');
  box.className = 'result-boss';
  const title = document.createElement('div');
  title.className = 'result-boss-title';
  title.textContent = boss.title;
  const reward = document.createElement('div');
  reward.className = 'result-boss-reward';
  reward.textContent = boss.reward;
  box.append(title, reward);
  if (boss.unlock) {
    const unlock = document.createElement('div');
    unlock.className = 'result-boss-unlock';
    unlock.textContent = boss.unlock;
    box.append(unlock);
  }
  return box;
}

function resultMatchName(name: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-match';
  line.textContent = name;
  return line;
}

function resultLossSummary(enemyLeft: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-loss-summary';
  const remaining = document.createElement('span');
  remaining.className = 'result-loss-remaining';
  remaining.dataset.resultEnemyLeft = '';
  remaining.textContent = enemyLeft;
  line.append(remaining);
  return line;
}

function resultReasons(reasons: readonly ResultLossReasonModel[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'result-reasons';
  section.dataset.resultReasons = '';
  const title = document.createElement('h3');
  title.className = 'result-reasons-title';
  title.textContent = t('result.whyLost');
  section.append(title);
  for (const reason of reasons) {
    const card = document.createElement('article');
    card.className = 'result-reason';
    card.dataset.resultReason = '';
    const heading = document.createElement('div');
    heading.className = 'result-reason-title';
    heading.textContent = reason.title;
    const body = document.createElement('p');
    body.className = 'result-reason-body';
    body.textContent = reason.body;
    card.append(heading, body);
    if (reason.fix) {
      const fix = document.createElement('div');
      fix.className = 'result-reason-fix';
      const label = document.createElement('span');
      label.className = 'result-reason-fix-label';
      label.textContent = t('result.reasonFixLabel');
      const text = document.createElement('span');
      text.className = 'result-reason-fix-text';
      text.textContent = reason.fix;
      fix.append(label, text);
      card.append(fix);
    }
    const see = document.createElement('button');
    see.type = 'button';
    see.className = 'result-reason-see';
    see.dataset.resultScene = '';
    see.dataset.sceneSec = String(reason.atSec);
    see.textContent = t('result.seeScene');
    card.append(see);
    section.append(card);
  }
  return section;
}

function resultWork(members: readonly ResultWorkMemberModel[]): HTMLElement {
  const details = document.createElement('details');
  details.className = 'result-work';
  details.dataset.resultWork = '';
  const summary = document.createElement('summary');
  summary.textContent = t('result.workTitle');
  details.append(summary);
  const body = document.createElement('div');
  body.className = 'result-work-body';
  for (const member of members) {
    const block = document.createElement('div');
    block.className = 'result-work-member';
    block.dataset.workMember = member.id;
    const head = document.createElement('div');
    head.className = 'result-work-head';
    if (member.portrait) {
      head.append(faceImage({ className: 'result-work-face', src: member.portrait, alt: member.name }));
    }
    const words = document.createElement('div');
    words.className = 'result-work-words';
    const name = document.createElement('div');
    name.className = 'result-work-name';
    name.textContent = member.name;
    const stats = document.createElement('div');
    stats.className = 'result-work-stats';
    const parts = [t('result.workDealt', { n: member.dealt }), t('result.workTaken', { n: member.taken })];
    if (member.heal > 0) parts.push(t('result.workHeal', { n: member.heal }));
    stats.textContent = parts.join(t('list.sep'));
    words.append(name, stats);
    head.append(words);
    block.append(head);
    const rows = document.createElement('div');
    rows.className = 'result-work-rows';
    for (const row of member.rows) {
      const line = document.createElement('div');
      line.className = row.hits === 0 ? 'result-work-row zero' : 'result-work-row';
      const label = document.createElement('span');
      label.className = 'result-work-row-label';
      label.textContent = row.label;
      const count = document.createElement('span');
      count.className = 'result-work-count';
      const counts = [t('result.workHits', { n: row.hits })];
      if (row.misses > 0) counts.push(t('result.workMisses', { n: row.misses }));
      count.textContent = counts.join(' ');
      line.append(label, count);
      rows.append(line);
    }
    block.append(rows);
    body.append(block);
  }
  details.append(body);
  return details;
}

function resultFine(parts: readonly HTMLElement[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-fine';
  box.dataset.resultFine = '';
  box.append(...parts);
  return box;
}

function resultReport(model: ResultReportModel): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-report';
  box.dataset.resultReport = '';
  if (model.firstFallen) box.append(reportLine(model.firstFallen));
  if (model.remainingEnemies) box.append(reportLine(model.remainingEnemies));
  for (const text of model.unusedRules) box.append(reportLine(text));
  return box;
}

function reportLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}

function resultProgress(model: ResultProgressModel): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-progress';
  const money = document.createElement('div');
  money.className = 'result-line';
  money.dataset.resultProgress = 'money';
  money.textContent = model.money;
  const goal = document.createElement('div');
  goal.className = 'result-line';
  goal.dataset.resultProgress = 'goal';
  goal.textContent = model.goal;
  box.append(money, goal);
  return box;
}

function resultFacts(lines: readonly string[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-facts';
  for (const text of lines) {
    const line = document.createElement('div');
    line.className = 'result-line';
    line.textContent = text;
    box.append(line);
  }
  return box;
}

// The win's changes: the experience band of each member who fought and the money and material rows that grew.
function resultGains(model: ArenaGainModel): HTMLElement {
  const box = document.createElement('section');
  box.className = 'result-gains';
  box.dataset.resultGains = '';
  const head = document.createElement('div');
  head.className = 'result-gains-head';
  const title = document.createElement('span');
  title.className = 'result-gains-title';
  title.textContent = model.title;
  head.append(title);
  if (model.money) head.append(gainLine('money', model.money));
  if (model.materials) head.append(gainLine('materials', model.materials));
  box.append(head);
  const list = document.createElement('div');
  list.className = 'result-exp-list';
  for (const row of model.exp) list.append(resultExpRow(row));
  box.append(list);
  return box;
}

function gainLine(kind: 'money' | 'materials', text: string): HTMLElement {
  const line = document.createElement('span');
  line.className = 'result-gain-line';
  line.dataset.gain = kind;
  line.textContent = text;
  return line;
}

function resultExpRow(model: ArenaExpRowModel): HTMLElement {
  const row = document.createElement('div');
  row.className = 'result-exp-row';
  row.dataset.expMember = model.id;
  row.dataset.expFrom = String(model.beforeRatio);
  row.dataset.expTo = String(model.afterRatio);
  const name = document.createElement('span');
  name.className = 'result-exp-name';
  name.textContent = model.name;
  const band = document.createElement('span');
  band.className = 'result-exp-band';
  const fill = document.createElement('span');
  fill.className = 'result-exp-fill';
  fill.style.width = `${model.beforeRatio * 100}%`;
  fill.dataset.expTo = `${model.afterRatio * 100}%`;
  band.append(fill);
  row.append(name, band);
  // A capped member who gained nothing says just "上限" beside the full band, without a "0" value.
  if (!(model.capped && model.gained === 0)) {
    const value = document.createElement('span');
    value.className = 'result-exp-value';
    value.textContent = model.gained > 0 ? t('result.expGain', { n: model.gained }) : '0';
    row.append(value);
  }
  if (model.level) {
    const level = document.createElement('span');
    level.className = model.capped ? 'result-exp-level capped' : 'result-exp-level';
    level.textContent = model.level;
    row.append(level);
  }
  return row;
}

// Stretch each experience band from where it stood before the win to where it stands after it.
function growResultBands(box: HTMLElement): void {
  const fills: HTMLElement[] = [];
  for (const fill of box.querySelectorAll<HTMLElement>('.result-exp-fill')) {
    const from = Number.parseFloat(fill.style.width);
    const to = Number.parseFloat(fill.dataset.expTo ?? '0');
    if (!Number.isFinite(to) || from === to) continue;
    fills.push(fill);
  }
  if (fills.length === 0) return;
  // Read the start widths once so the next frame moves the bands instead of showing them already filled.
  void box.offsetWidth;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      for (const fill of fills) {
        const to = Number.parseFloat(fill.dataset.expTo ?? '0');
        fill.style.width = `${to}%`;
      }
    });
  });
}

function resultNote(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-note';
  line.textContent = text;
  return line;
}

function resultCloseButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'result-close';
  button.textContent = t('result.close');
  return button;
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}

// The frame ducks the screen's song while it covers the stage, unless a jingle is already playing (its timer restores
// the volume when it ends).
function duckResultMusic(open: boolean): void {
  if (resultAudio.jinglePlaying()) return;
  musicVolume(open ? MUSIC_TUNE.resultDuck : 1);
}

function playOutcomeSound(jingle: JingleKind | null): void {
  if (jingle) resultAudio.playJingle(jingle);
  else duckResultMusic(true);
}

// The result's own sound: a win and a loss are the jingle's effect, and a time-up draw is the lower pair.
function playResultSfx(outcome: BattleOutcome): void {
  if (outcome !== 'draw') return;
  sfx('gl.timeout', SFX_GAP['gl.timeout']);
}

function playDiveEndSfx(end: DiveEnd): void {
  if (end === 'clear') return; // the victory jingle already plays
  const name = end === 'wipe' ? 'gl.wipe' : 'gl.diveReturn';
  sfx(name, SFX_GAP[name]);
}

// The conquest, the companion who joins, and the skill or slot the new rank opens, each a beat after the last.
function playRewardSfx(sound: ArenaResultSound): void {
  let delay = SFX_TUNE.rewardDelayMs;
  if (sound.conquered) {
    // the conquest jingle already plays the fanfare; only the companions and the skills follow it
    if (!resultAudio.jinglePlaying()) window.setTimeout(() => sfx('gl.conquest', SFX_GAP['gl.conquest']), delay);
    delay += SFX_GAP['gl.conquest'];
  }
  if (sound.recruited > 0) {
    window.setTimeout(() => sfx('gl.recruit', SFX_GAP['gl.recruit']), delay);
    delay += SFX_GAP['gl.recruit'];
  }
  if (sound.unlocks > 0 || sound.rewards > 0) {
    window.setTimeout(() => sfx('gl.skillOpen', SFX_GAP['gl.skillOpen']), delay);
  }
}
