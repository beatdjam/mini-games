// The lost match's part of the result: the enemy's remaining HP, the reason cards, each member's work and the folded
// small print.
import { t } from '@engine/core/index.ts';
import { faceImage } from '../parts/faces.ts';
import type { ResultLossReasonModel, ResultWorkMemberModel } from './lossModel.ts';

export function resultLossSummary(enemyLeft: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-loss-summary';
  const remaining = document.createElement('span');
  remaining.className = 'result-loss-remaining';
  remaining.dataset.resultEnemyLeft = '';
  remaining.textContent = enemyLeft;
  line.append(remaining);
  return line;
}

export function resultReasons(reasons: readonly ResultLossReasonModel[]): HTMLElement {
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

export function resultWork(members: readonly ResultWorkMemberModel[]): HTMLElement {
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

export function resultFine(parts: readonly HTMLElement[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-fine';
  box.dataset.resultFine = '';
  box.append(...parts);
  return box;
}
