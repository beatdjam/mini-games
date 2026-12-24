// The result frame: the battle's win or loss, the league's rewards and conquest, the dive's floors, and the small
// button that opens the frame again. The words and rows come from pure models; the draws below make the DOM from them.
// The frame also owns the fight's four way-on buttons while it shows: it moves them under itself and puts them back.
import { el, t } from '@engine/core/index.ts';
import type { ArenaExample } from '../../data/arena.ts';
import type { JingleKind } from '../../data/music.ts';
import type { BattleResultModel, ArenaResultModel } from '../result/battleModel.ts';
import type { DiveResultModel, GuildDiveResultModel, BatchDiveResultModel } from '../result/diveModel.ts';
import { playOutcomeSound, playResultSfx, playDiveEndSfx, playRewardSfx } from '../result/sound.ts';
import {
  prepareFightActions,
  restoreFightActions,
  applyFightActions,
  resultActions,
  batchGoButton,
} from '../result/actions.ts';
import { openResultFrame } from '../result/frame.ts';
import {
  resultBody,
  resultHeadline,
  resultMatchName,
  resultReport,
  resultProgress,
  resultFacts,
  resultNote,
  resultCloseButton,
} from '../result/parts.ts';
import { resultLossSummary, resultReasons, resultWork, resultFine } from '../result/lossView.ts';
import { conquestReveal, rewardReveal, resultGains, growResultBands } from '../result/rewardView.ts';
import { batchResultRow, diveExpRow, diveTraceRow, resultBossReveal } from '../result/diveView.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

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

// The examples of the parts the last first win showed, in the order the reveal panel draws them.
let revealExamples: ArenaExample[] = [];

// The member whose rules the result's Rebuild button opens, by party order; null when no row went unused.
let rebuildMemberIndex: number | null = null;

export function resultRebuildMemberIndex(): number | null {
  return rebuildMemberIndex;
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

// The example the result frame's nth "build this" button applies, or undefined after the frame changed.
export function revealExampleAt(index: number): ArenaExample | undefined {
  return revealExamples[index];
}

export function closeRewardReveal(): void {
  $('glResult').querySelector('.arena-reveal')?.remove();
  revealExamples = [];
}
