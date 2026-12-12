// The matchup chart: the cycle and the straight edges ELEMENT_BEATS holds, drawn with each attribute's color.
import { t } from '@engine/core/index.ts';
import { ELEMENTS, ELEMENT_BEATS } from '../../data/elements.ts';
import type { Element } from '../../data/types.ts';
import { elementCycle } from '../../logic/elements.ts';
import { elementChip } from '../elementHints.ts';

export interface ElementChartModel {
  cycle: Element[];
  pairs: { from: Element; to: Element }[];
}

// The chart's two rows: the cycle, then the edges that do not already sit in it.
export function elementChartModel(): ElementChartModel {
  const cycle = elementCycle();
  const pairs: { from: Element; to: Element }[] = [];
  for (const from of ELEMENTS) {
    const to = ELEMENT_BEATS[from];
    if (!to || cycle.includes(from)) continue;
    pairs.push({ from, to });
  }
  return { cycle, pairs };
}

// Draw the chart in the battle info popup, under its own small heading.
export function renderElementChart(box: HTMLElement): void {
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'element-chart-head';
  head.textContent = t('element.chart.title');
  box.append(head);

  const { cycle, pairs } = elementChartModel();
  if (cycle.length) box.append(elementChain(cycle));
  if (pairs.length) {
    const line = document.createElement('div');
    line.className = 'element-chart-pairs';
    line.append(...pairs.map(pair => elementPair(pair.from, pair.to)));
    box.append(line);
  }
}

// The cycle as one small row: fire -> wind -> earth -> water -> fire.
function elementChain(cycle: readonly Element[]): HTMLElement {
  const chain = document.createElement('div');
  chain.className = 'element-chain';
  cycle.forEach(element => {
    chain.append(elementNode(element));
    const arrow = document.createElement('span');
    arrow.className = 'element-arrow';
    arrow.textContent = '→';
    chain.append(arrow);
  });
  const first = cycle[0];
  if (first) chain.append(elementNode(first));
  return chain;
}

function elementPair(from: Element, to: Element): HTMLElement {
  const pair = document.createElement('span');
  pair.className = 'element-pair';
  const arrow = document.createElement('span');
  arrow.className = 'element-beat';
  arrow.textContent = '→';
  pair.append(elementNode(from), arrow, elementNode(to));
  return pair;
}

function elementNode(element: Element): HTMLElement {
  return elementChip(element, 'element-node');
}
