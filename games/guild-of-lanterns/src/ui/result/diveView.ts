// The dive's part of the result: the boss it beat, each floor's remaining HP, each member's experience, and the batch's
// table and totals.
import type {
  BatchDiveResultModel,
  BatchDiveRowModel,
  BossVictoryModel,
  DiveExpShareModel,
  DiveFloorRowModel,
  DiveResultModel,
} from './diveModel.ts';
import { resultNote } from './parts.ts';

export function batchResultTable(model: BatchDiveResultModel): HTMLElement {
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
  return table;
}

export function batchResultTotal(model: BatchDiveResultModel): HTMLElement {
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
  return total;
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

export function diveExpList(shares: readonly DiveExpShareModel[]): HTMLElement {
  const list = document.createElement('div');
  list.className = 'dive-exp';
  for (const share of shares) list.append(diveExpRow(share));
  return list;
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

// The floors' title and one row for each floor, or nothing for a dive that fought none.
export function appendDiveFloors(body: HTMLElement, model: DiveResultModel): void {
  if (!model.floorsTitle) return;
  body.append(resultNote(model.floorsTitle));
  for (const floor of model.floors) body.append(diveTraceRow(floor));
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

export function resultBossReveal(boss: BossVictoryModel): HTMLElement {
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
