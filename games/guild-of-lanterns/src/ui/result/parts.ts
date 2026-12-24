// The lines every result frame is built from: the headline, the scrolling middle, the match name, the facts, the report,
// the money and goal, a note and the close button.
import { t } from '@engine/core/index.ts';
import type { ResultHeadlineModel, ResultProgressModel, ResultReportModel } from './reportModel.ts';

// The result frame keeps the headline above and the buttons below, and scrolls only this middle part when the words
// do not fit the screen's height.
export function resultBody(): HTMLElement {
  const body = document.createElement('div');
  body.className = 'result-body';
  return body;
}

export function resultHeadline(model: ResultHeadlineModel): HTMLElement {
  const line = document.createElement('div');
  line.className = `result-headline ${model.tone}`;
  line.textContent = model.text;
  return line;
}

export function resultMatchName(name: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-match';
  line.textContent = name;
  return line;
}

export function resultReport(model: ResultReportModel): HTMLElement {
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

export function resultProgress(model: ResultProgressModel): HTMLElement {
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

export function resultFacts(lines: readonly string[]): HTMLElement {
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

export function resultNote(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-note';
  line.textContent = text;
  return line;
}

export function resultCloseButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'result-close';
  button.textContent = t('result.close');
  return button;
}
