// The result of a dive: the trial's, the guild's with its experience, records and rescues, and the one result of a batch of
// parties. Pure models.
import { pct, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import { BOSSES } from '../../data/bosses.ts';
import { LEAGUES } from '../../data/leagues.ts';
import type { JingleKind } from '../../data/music.ts';
import type { BossId, DungeonId } from '../../data/types.ts';
import { memberDef, type GuildProgress } from '../../logic/arena.ts';
import type { DiveEnd, DiveFloor, DiveResult, GuildDive, LeagueRescue, RescueOutcome } from '../../logic/dive.ts';
import { levelProgress, memberLevelCap } from '../../logic/growth.ts';
import { guildDiveResult, type GuildBatchResult } from '../../logic/guildDive.ts';
import { memberNameById } from '../members.ts';
import { type FightActionsModel, type ResultNextModel, homeNextModel, resultNextModel } from './nextModel.ts';
import {
  type ResultHeadlineModel,
  type ResultProgressModel,
  resultProgressModel,
  diveHeadlineModel,
  type ResultReportModel,
  diveReportModel,
} from './reportModel.ts';
import { type ResultLossReasonModel, lossReasonModelsFromSaved } from './lossModel.ts';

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
    rescuedSafe: rescued.safe.length > 0 ? rescuedLine(arena, 'dive.rescuedSafe', rescued.safe) : null,
    rescuedDowned: rescued.downed.length > 0 ? rescuedLine(arena, 'dive.rescuedDowned', rescued.downed) : null,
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
function rescuedLine(arena: GuildProgress, key: string, ids: readonly string[]): string {
  return t(key, { names: ids.map(id => memberNameById(arena, id)).join(t('list.sep')) });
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
function diveExpShares(dive: GuildDive): { id: string; exp: number }[] {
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
