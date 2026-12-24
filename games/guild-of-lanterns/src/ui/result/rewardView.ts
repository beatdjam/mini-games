// The won match's part of the result: the experience bands and gains, the conquest and the parts a first win added.
import { t } from '@engine/core/index.ts';
import { heading } from '../parts/headings.ts';
import { faceImage } from '../parts/faces.ts';
import type {
  ConquestMemberModel,
  ConquestModel,
  RewardPartModel,
  RewardModel,
  ArenaExpRowModel,
  ArenaGainModel,
} from './rewardModel.ts';

// The conquest frame: the member who joins, the seat it opened, and one short line for each skill, slot and stat gain
// the new rank opened.
export function conquestReveal(model: ConquestModel): HTMLElement {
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
export function rewardReveal(model: RewardModel): HTMLElement {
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

// The win's changes: the experience band of each member who fought and the money and material rows that grew.
export function resultGains(model: ArenaGainModel): HTMLElement {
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
export function growResultBands(box: HTMLElement): void {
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

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
