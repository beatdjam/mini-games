// The result frame: the battle's win or loss, the league's rewards and conquest, the dive's floors, and the small
// button that opens the frame again. The words and rows come from pure models; the draws below make the DOM from them.
// The frame also owns the fight's four way-on buttons while it shows: it moves them under itself and puts them back.
import { el, t } from '@engine/core/index.ts';
import { musicVolume, sfx } from '@engine/audio/index.ts';
import type { ArenaExample } from '../../data/arena.ts';
import { MUSIC_TUNE, type JingleKind } from '../../data/music.ts';
import { SFX_GAP, SFX_TUNE } from '../../data/sfx.ts';
import type { BattleOutcome } from '../../logic/battle.ts';
import type { DiveEnd } from '../../logic/dive.ts';
import { heading } from '../parts/headings.ts';
import { reasonNode } from '../reasons.ts';
import { faceImage } from '../parts/faces.ts';
import { FIGHT_ACTION_IDS, type FightActionsModel, type ResultNextModel } from '../result/nextModel.ts';
import type { ResultHeadlineModel, ResultProgressModel, ResultReportModel } from '../result/reportModel.ts';
import type { ResultLossReasonModel, ResultWorkMemberModel } from '../result/lossModel.ts';
import type {
  ConquestMemberModel,
  ConquestModel,
  RewardPartModel,
  RewardModel,
  ArenaExpRowModel,
  ArenaGainModel,
} from '../result/rewardModel.ts';
import type { BattleResultModel, ArenaResultSound, ArenaResultModel } from '../result/battleModel.ts';
import type {
  DiveFloorRowModel,
  DiveResultModel,
  DiveExpShareModel,
  BossVictoryModel,
  GuildDiveResultModel,
  BatchDiveRowModel,
  BatchDiveResultModel,
} from '../result/diveModel.ts';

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
