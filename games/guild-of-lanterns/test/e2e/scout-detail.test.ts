// A scout card at the desk carries its skill chips in one line, and its name or face opens the same detail panel as a
// member's roster card. Before hiring the panel shows stats, growth, the personal cap, skills, conditions and skills to
// come with "雇う前" in place of the experience band, and its hire button hires the scout and closes the panel.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { describeAction } from '../../src/ui/describe.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const guild = noviceConqueredGuild();
guild.money = 500;

beforeAll(async () => {
  await bootPage(guild);
});

test('a scout card shows its skill chips in one line and folds the rest into a count', () => {
  showGuildTab('reception');
  const saved = loadGuildProgress();
  const candidate = saved.scouts.find(scout => scout.classKind === 'cleric')!;
  const card = el<HTMLElement>(`#glReception [data-scout="${candidate.id}"]`);
  const box = card.querySelector<HTMLElement>('.reception-scout-skills')!;
  const chips = [...box.querySelectorAll<HTMLElement>('[data-skill]')];
  expect(chips.map(chip => chip.dataset.skill)).toEqual(['heal', 'prayer']);
  expect(chips.map(chip => chip.textContent)).toEqual([t('action.heal'), t('action.prayer')]);
  expect(box.querySelector('.reception-scout-skills-more')?.textContent).toBe(t('guild.scoutMoreSkills', { n: 1 }));
  // The chips and the count stay on one line inside the card.
  const tops = [...box.children].map(child => child.getBoundingClientRect().top);
  for (const top of tops.slice(1)) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
  expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth + 1);
  expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right + 0.5);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="reception"]'), 'reception');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The face opens the same detail as the name, and the close button puts it away.
  el<HTMLButtonElement>(`#glReception [data-scout="${candidate.id}"] .reception-scout-open-face`).click();
  expect(el('#glRosterDetail .roster-detail-name')?.textContent).toBe(t(candidate.name));
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(el('#glRosterDetail')).toBeNull();
});

test('the scout detail shows its skills and numbers before hiring, and the hire button takes it onto the roster', () => {
  showGuildTab('reception');
  const saved = loadGuildProgress();
  const candidate = saved.scouts.find(scout => scout.classKind === 'archer')!;
  const card = el<HTMLElement>(`#glReception [data-scout="${candidate.id}"]`);
  el<HTMLButtonElement>(`#glReception [data-scout="${candidate.id}"] .reception-scout-name`).click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.querySelector('.roster-detail-name')?.textContent).toBe(t(candidate.name));

  // The numbers are the card's numbers, plus the pool the class spends.
  const cardStats = new Map(
    [...card.querySelectorAll<HTMLElement>('.reception-scout-stat')].map(stat => [
      stat.dataset.stat ?? '',
      stat.querySelector('.reception-scout-stat-value')?.textContent ?? '',
    ]),
  );
  for (const key of ['hp', 'atk', 'def', 'speed']) {
    expect(detail.querySelector<HTMLElement>(`[data-stat="${key}"] dd`)?.textContent).toBe(cardStats.get(key));
  }
  expect(detail.querySelector('[data-stat="spirit"], [data-stat="mp"]')).not.toBeNull();
  expect(detail.querySelector('.roster-detail-growth')?.textContent).toBe(t(`growth.${candidate.growthKind}`));
  expect(detail.querySelector<HTMLElement>('.roster-detail-cap')?.textContent).toBe(
    t('guild.level', { n: candidate.growthCap }),
  );
  expect(detail.querySelector('.roster-detail-before-hire')?.textContent).toBe(t('guild.detail.beforeHire'));
  expect(detail.querySelector('.roster-detail-exp .level-band')).toBeNull();
  expect(detail.querySelector('.roster-detail-exp .level-cap')).toBeNull();

  // Every skill it holds names itself, and a press puts the one-line effect under them.
  expect(detail.querySelector('[data-roster-skill="aimedShot"]')?.textContent).toBe(t('action.aimedShot'));
  const skill = detail.querySelector<HTMLButtonElement>('[data-roster-skill="doubleShot"]')!;
  expect(skill.textContent).toBe(t('action.doubleShot'));
  skill.click();
  const updated = el<HTMLElement>('#glRosterDetail');
  expect(updated.querySelector('.roster-detail-effect')?.textContent).toBe(describeAction('doubleShot'));
  expect(updated.querySelector('[data-condition="flyingEnemy"]')?.textContent).toBe(t('condition.flyingEnemy'));
  const future = [...updated.querySelectorAll<HTMLElement>('.roster-detail-future-row')];
  expect(future.map(row => row.dataset.rank)).toEqual(['3', '4']);
  expect(future[0]!.querySelector('.roster-detail-away')?.textContent).toBe(t('guild.detail.conquestsUntil', { n: 1 }));

  // The panel and its hire button stay inside a wide 1280x800 screen.
  const panel = updated.querySelector<HTMLElement>('.roster-detail-card')!;
  expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth + 1);
  expect(updated.scrollWidth).toBeLessThanOrEqual(updated.clientWidth + 1);
  const detailRect = updated.getBoundingClientRect();
  expect(detailRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(detailRect.right).toBeLessThanOrEqual(1280.5);
  expect(detailRect.top).toBeGreaterThanOrEqual(-0.5);
  expect(detailRect.bottom).toBeLessThanOrEqual(800.5);
  const hire = updated.querySelector<HTMLButtonElement>('[data-scout-detail-hire]')!;
  expect(hire.disabled).toBe(false);
  expect(hire.textContent).toBe(t('guild.scoutHire'));
  hire.scrollIntoView({ block: 'center', inline: 'nearest' });
  const hireRect = hire.getBoundingClientRect();
  expect(hireRect.left).toBeGreaterThanOrEqual(-0.5);
  expect(hireRect.right).toBeLessThanOrEqual(1280.5);
  expect(hireRect.top).toBeGreaterThanOrEqual(-0.5);
  expect(hireRect.bottom).toBeLessThanOrEqual(800.5);

  // Hiring pays the price, opens the hired member's detail, takes the card away and puts the scout on the roster.
  hire.click();
  const after = loadGuildProgress();
  expect(el('#glRosterDetail .roster-detail-name')?.textContent).toBe(t(candidate.name));
  expect(el('#glRosterDetail [data-scout-detail-hire]')).toBeNull();
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(el('#glRosterDetail')).toBeNull();
  expect(after.money).toBe(saved.money - candidate.price);
  expect(after.roster).toContain(candidate.id);
  expect(after.scouts.map(scout => scout.id)).not.toContain(candidate.id);
  expect(el(`#glReception [data-scout="${candidate.id}"]`)).toBeNull();
  showGuildTab('roster');
  expect(el(`#glRoster [data-roster-member="${candidate.id}"]`)).not.toBeNull();
});
