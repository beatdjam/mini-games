// The result screens: the battle's, the league match's, the dive's and the batch's. Each one fills its frame from a
// model in ui/result/ with the parts there, puts the way-on buttons under it, opens it and plays its sounds. The page
// reads back from here what the last result leaves behind: its first loss reason, the member to rebuild and the examples.
import { el, t } from '@engine/core/index.ts';
import type { ArenaExample } from '../../data/arena.ts';
import type { JingleKind } from '../../data/music.ts';
import {
  applyFightActions,
  batchGoButton,
  prepareFightActions,
  restoreFightActions,
  resultActions,
} from '../result/actions.ts';
import type { ArenaResultModel, BattleResultModel } from '../result/battleModel.ts';
import type { BatchDiveResultModel, DiveResultModel, GuildDiveResultModel } from '../result/diveModel.ts';
import {
  appendDiveFloors,
  batchResultTable,
  batchResultTotal,
  diveExpList,
  resultBossReveal,
} from '../result/diveView.ts';
import { openResultFrame } from '../result/frame.ts';
import { resultFine, resultLossSummary, resultReasons, resultWork } from '../result/lossView.ts';
import {
  resultBody,
  resultCloseButton,
  resultFacts,
  resultHeadline,
  resultMatchName,
  resultNote,
  resultProgress,
  resultReport,
} from '../result/parts.ts';
import { conquestReveal, growResultBands, resultGains, rewardReveal } from '../result/rewardView.ts';
import { playDiveEndSfx, playOutcomeSound, playResultSfx, playRewardSfx } from '../result/sound.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The heading of the first loss reason, kept on the build screen after "fix the plan" opens it.
let firstLossReasonTitle: string | null = null;

export function resultLossReasonTitle(): string | null {
  return firstLossReasonTitle;
}

export function clearResultLossReason(): void {
  firstLossReasonTitle = null;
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
  firstLossReasonTitle = model.reasons[0]?.title ?? null;
  restoreFightActions();
  box.replaceChildren();
  revealExamples = [];
  rebuildMemberIndex = model.report?.unusedMemberIndex ?? null;
  box.append(resultHeadline(model.headline));
  const body = resultBody();
  if (model.headline.tone === 'lose') fillArenaLoss(body, model);
  else fillArenaWin(body, model);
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
  scrollLogToEnd();
}

// A loss puts why it was lost first; the numbers and notes go into the small print under it.
function fillArenaLoss(body: HTMLElement, model: ArenaResultModel): void {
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
}

// A win, or a draw, with what it brought.
function fillArenaWin(body: HTMLElement, model: ArenaResultModel): void {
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
  appendDiveFloors(body, model);
  box.append(body);
  finishDiveFrame(box, model);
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
  for (const note of [model.record, model.wear, model.leftBehind]) if (note) body.append(resultNote(note));
  if (model.expTitle) body.append(resultNote(model.expTitle), diveExpList(model.expShares));
  for (const note of [model.rescue, model.rescuedSafe, model.rescuedDowned, model.stranded]) {
    if (note) body.append(resultNote(note));
  }
  appendDiveFloors(body, model);
  box.append(body);
  finishDiveFrame(box, model);
}

// The end of a dive's frame, the trial's and the guild's: the buttons, the opening and the sounds.
function finishDiveFrame(box: HTMLElement, model: DiveResultModel): void {
  applyFightActions(model.actions);
  box.append(resultActions(model.next));
  box.append(resultCloseButton());
  openResultFrame(box);
  playOutcomeSound(model.jingle);
  playDiveEndSfx(model.end);
  scrollLogToEnd();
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
  body.append(resultMatchName(model.count), batchResultTable(model));
  for (const note of [model.wear, model.leftBehind]) if (note) body.append(resultNote(note));
  body.append(batchResultTotal(model));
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
  scrollLogToEnd();
}

function scrollLogToEnd(): void {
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
