// The build screen's hundred-run test: the trial's battle or dive fought VIEW_TUNE.batchRuns times with different seeds,
// and the league match tried without settling it. The lines and the depth rows come from pure models; the draws below
// put them in the build screen's boxes.
import { el, t } from '@engine/core/index.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import type { GambitRule } from '../../data/gambits.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import type { DungeonId } from '../../data/types.ts';
import { deployedMembers, startArenaBattle } from '../../logic/arena.ts';
import { battleResult, createBattle, stepBattle } from '../../logic/battle.ts';
import { runDive } from '../../logic/dive.ts';
import { emptyTally, tallyInto } from '../../logic/tally.ts';
import { randomSeed, type FightSession } from '../fight/session.ts';
import { heading } from '../parts/headings.ts';
import { hideResultFrame } from '../screens/result.ts';
import { arenaMatch, guildArena, pageData } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The share of the runs that ended one way, as the batch boxes show it.
export function batchRate(count: number, runs: number = VIEW_TUNE.batchRuns): string {
  return `${((count / runs) * 100).toFixed(1)}%`;
}

export interface BatchTextModel {
  title: string;
  lines: string[];
}

// A trial battle's hundred runs: the win rate and the average remaining HP.
export function battleBatchModel(wins: number, totalHp: number): BatchTextModel {
  return {
    title: t('batch.title'),
    lines: [
      t('batch.runs', { n: VIEW_TUNE.batchRuns }),
      `${t('batch.winRateLabel')}: ${batchRate(wins)}`,
      `${t('batch.avgHpLabel')}: ${((totalHp / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`,
    ],
  };
}

// A league match's trial: no settlement, only the win rate, the average length and one line chosen by the win rate.
export interface ArenaBatchModel extends BatchTextModel {
  advice: string;
}

// The one line a trial's win rate earns: high at or above the high cut-off, low below the low one, middle in between.
export function winRateAdvice(wins: number, runs: number = VIEW_TUNE.batchRuns): string {
  const pct = runs > 0 ? (wins / runs) * 100 : 0;
  if (pct >= VIEW_TUNE.batchWinRateHighPct) return t('batch.adviceHigh');
  if (pct < VIEW_TUNE.batchWinRateLowPct) return t('batch.adviceLow');
  return t('batch.adviceMid');
}

export function arenaBatchModel(wins: number, totalSec: number): ArenaBatchModel {
  return {
    title: t('batch.title'),
    lines: [
      t('batch.runs', { n: VIEW_TUNE.batchRuns }),
      `${t('batch.winRateLabel')}: ${batchRate(wins)}`,
      t('batch.avgTimeLabel', { sec: (totalSec / VIEW_TUNE.batchRuns).toFixed(1) }),
    ],
    advice: winRateAdvice(wins),
  };
}

// One row of the dives' depth distribution: the depth, how often it ended there, and its bar's share of the tallest.
export interface DiveBatchDepthRow {
  label: string;
  width: string;
  count: string;
}

// A dive's hundred runs: how each ended, the average depth and reward, and the depth distribution.
export interface DiveBatchModel extends BatchTextModel {
  depthTitle: string;
  depthRows: DiveBatchDepthRow[];
}

export function diveBatchModel(
  counts: Readonly<Record<string, number>>,
  depths: readonly number[],
  totalDepth: number,
  totalExp: number,
  totalMoney: number,
): DiveBatchModel {
  const most = Math.max(...depths);
  return {
    title: t('dive.batch.title'),
    lines: [
      t('batch.runs', { n: VIEW_TUNE.batchRuns }),
      t('dive.batch.outcomes', {
        return: batchRate(counts.return ?? 0),
        clear: batchRate(counts.clear ?? 0),
        wipe: batchRate(counts.wipe ?? 0),
      }),
      t('dive.batch.avgDepth', { n: (totalDepth / VIEW_TUNE.batchRuns).toFixed(1) }),
      t('dive.batch.avgReward', {
        exp: (totalExp / VIEW_TUNE.batchRuns).toFixed(1),
        money: (totalMoney / VIEW_TUNE.batchRuns).toFixed(1),
      }),
    ],
    depthTitle: t('dive.batch.distribution'),
    depthRows: depths.map((count, floor) => ({
      label: t('dive.batch.depthLabel', { n: floor }),
      width: `${most === 0 ? 0 : (count / most) * 100}%`,
      count: String(count),
    })),
  };
}

// The state the batch reads from the page: the playback, the party's rule counts, and the page's own dive.
export interface BatchInput {
  session: FightSession;
  rules(): readonly (readonly GambitRule[])[];
  hitsChanged(): void;
  // A hundred runs leave no dive to resume, so the page forgets the one it kept.
  clearDive(): void;
  arena: boolean;
  dungeonMode: boolean;
  dive: boolean;
  dungeonId: DungeonId;
}

// The build screen's test run: fights the chosen league match VIEW_TUNE.batchRuns times with different seeds, then puts
// the average hits beside each rule row and the share of wins in the result box. It never settles the match, so a win
// here does not advance the guild.
export function runArenaTestRun(input: BatchInput): void {
  if (!input.arena) return;
  if (deployedMembers(guildArena()).length === 0) return;
  input.session.stopTimer();
  const base = randomSeed();
  let wins = 0;
  let totalSec = 0;
  const totals = emptyTally(input.rules().map(rules => rules.length));
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const run = startArenaBattle(guildArena(), arenaMatch(), (base + i) >>> 0);
    while (!run.done) {
      stepBattle(run);
      tallyInto(totals, run.events);
    }
    const result = battleResult(run);
    if (result.outcome === 'win') wins++;
    totalSec += result.sec;
  }
  input.session.showAverage(
    totals.hits.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    totals.misses.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
  );
  input.hitsChanged();
  const model = arenaBatchModel(wins, totalSec);
  const box = $('glBuildBatchResult');
  box.replaceChildren();
  box.append(titleLine(model.title));
  for (const line of model.lines) box.append(textLine(line));
  const advice = textLine(model.advice);
  advice.dataset.batchAdvice = '';
  box.append(advice);
  box.hidden = false;
}

// The hundred-run button: clears the last battle and dive, then runs the mode's own batch.
export function runBatch(input: BatchInput): void {
  if (input.arena || input.dungeonMode) return;
  input.session.stopTimer();
  input.session.dropRun();
  input.clearDive();
  input.session.clearHits();
  input.hitsChanged();
  clearDiveStatus();
  if (input.dive) runDiveBatch(input);
  else runBattleBatch(input);
}

function runBattleBatch(input: BatchInput): void {
  input.session.stopTimer();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  const data = pageData();
  const base = randomSeed();
  let wins = 0;
  let hp = 0;
  const totals = emptyTally(input.rules().map(rules => rules.length));
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const run = createBattle({
      encounter: data.encounter,
      seed: (base + i) >>> 0,
      level: data.level,
      partyGambits: data.rules,
      fallbacks: data.fallbacks,
    });
    while (!run.done) {
      stepBattle(run);
      tallyInto(totals, run.events);
    }
    const result = battleResult(run);
    if (result.outcome === 'win') wins++;
    hp += result.allyHpRatio;
  }
  input.session.showAverage(
    totals.hits.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    totals.misses.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
  );
  input.hitsChanged();
  const model = battleBatchModel(wins, hp);
  const box = $('glBatchResult');
  box.replaceChildren();
  box.append(titleLine(model.title));
  for (const line of model.lines) box.append(textLine(line));
  box.hidden = false;
}

// A hundred dives with different seeds: how each one ended, the depth distribution and the average reward.
function runDiveBatch(input: BatchInput): void {
  input.session.stopTimer();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  const data = pageData();
  const base = randomSeed();
  const dungeon = DUNGEONS[input.dungeonId];
  const counts: Record<string, number> = { return: 0, clear: 0, wipe: 0 };
  const depths = new Array<number>(dungeon.floors.length + 1).fill(0);
  let depth = 0;
  let exp = 0;
  let money = 0;
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const result = runDive({
      dungeon: input.dungeonId,
      seed: (base + i) >>> 0,
      level: data.level,
      retreat: [data.retreat],
      partyGambits: data.rules,
      fallbacks: data.fallbacks,
    });
    counts[result.end] = (counts[result.end] ?? 0) + 1;
    depths[result.depth] = (depths[result.depth] ?? 0) + 1;
    depth += result.depth;
    exp += result.exp;
    money += result.money;
  }
  const model = diveBatchModel(counts, depths, depth, exp, money);
  const box = $('glBatchResult');
  box.replaceChildren();
  box.append(titleLine(model.title));
  for (const line of model.lines) box.append(textLine(line));
  box.append(textLine(model.depthTitle));
  for (const row of model.depthRows) box.append(distributionRow(row));
  box.hidden = false;
}

function clearDiveStatus(): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  box.hidden = true;
}

function distributionRow(row: DiveBatchDepthRow): HTMLElement {
  const line = document.createElement('div');
  line.className = 'dive-dist';
  const label = document.createElement('span');
  label.textContent = row.label;
  const bar = document.createElement('div');
  bar.className = 'bar gl-bar';
  const fill = document.createElement('span');
  fill.style.width = row.width;
  bar.append(fill);
  const number = document.createElement('span');
  number.className = 'dive-count';
  number.textContent = row.count;
  line.append(label, bar, number);
  return line;
}

function titleLine(text: string): HTMLElement {
  return heading(text, 'result-title gl-head');
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
