import { expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
// loads the language files and starts the page, as the real page does
import '../../src/main.ts';
import { describeAction, describeCondition } from '../../src/ui/describe.ts';

const select = (selector: string): HTMLSelectElement => el<HTMLSelectElement>(selector);

function change(selector: string, value: string): void {
  const element = select(selector);
  element.value = value;
  element.dispatchEvent(new Event('change'));
}

test('the page opens, builds a preset, plays one battle and drops through a dive', async () => {
  expect(el('#glApp').getBoundingClientRect().width).toBeGreaterThan(0);
  expect(el('[data-i18n="app.title"]').textContent).toBe(t('app.title'));

  // the builder always shows the matchup chart: the ring of four, the light-dark pair, and arrows
  expect(el('#glElementChart').querySelectorAll('.element-node')).toHaveLength(6);
  expect(el('#glElementChart').querySelectorAll('.element-arrow')).toHaveLength(4);
  expect(el('#glElementChart .element-pair .element-node.dark')).toBeTruthy();

  // the one-encounter trial still works: load the flying preset and watch one battle
  change('#glDungeon', 'single');
  expect(el('#glEncounterRow').hidden).toBe(false);
  select('#glPreset').value = 'flying';
  el<HTMLButtonElement>('#glLoadPreset').click();
  expect(select('#glParty [data-member="2"][data-slot="0"][data-role="when"]').value).toBe('flyingEnemy');
  expect(select('#glParty [data-member="2"][data-slot="0"][data-role="then"]').value).toBe('attack');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="when"]').value).toBe('toughEnemy');

  // the swordsman's preset starts with "an enemy is there -> nearest", so the rows below it are faint and say why
  const stopped = el('#glParty .rule[data-member="0"][data-slot="1"]');
  expect(stopped.classList.contains('dead')).toBe(true);
  expect(stopped.querySelector('.rule-dead-note')?.textContent).toBe(t('builder.deadBlocked', { n: 1 }));

  // the gale encounter shows the wind element on its enemies, and the elements preset offers the mage skills
  change('#glEncounter', 'gale');
  expect(select('#glEncounter').querySelector('option[value="crypt"]')).toBeTruthy();
  expect(el('#glEnemies').querySelectorAll('.enemy-element.wind').length).toBeGreaterThan(0);
  expect(el('#glEnemies .element-note.weak-to').textContent).toContain(t('element.fire'));
  select('#glPreset').value = 'elements';
  el<HTMLButtonElement>('#glLoadPreset').click();
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="when"]').value).toBe('enemyWeakTo');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="value"]').value).toBe('fire');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="then"]').value).toBe('fireAttack');
  expect(
    select('#glParty [data-member="3"][data-slot="0"][data-role="then"]').querySelector('option[value="lightAttack"]'),
  ).toBeTruthy();

  // the row's own line explains the chosen condition and action; the dropdown choices carry the same words
  const desc = el('#glParty .rule[data-member="3"][data-slot="0"] .rule-desc');
  expect(desc.textContent).toContain(describeCondition({ kind: 'enemyWeakTo', element: 'fire' }));
  expect(desc.textContent).toContain(describeAction('fireAttack'));
  const fireChoice = select('#glParty [data-member="3"][data-slot="0"][data-role="then"]').querySelector(
    'option[value="fireAttack"]',
  );
  expect(fireChoice?.getAttribute('title')).toBe(describeAction('fireAttack'));

  // play at 4x: the field shows four allies and the enemies before the first action
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]').length).toBeGreaterThan(0);
  expect(el('#glStage').querySelectorAll('.field-unit.enemy .element-mark.wind').length).toBeGreaterThan(0);
  expect(el('#glStage .field-unit.enemy .element-note.weak-to').textContent).toContain(t('element.fire'));

  // clicking a character marks the enemies inside its reach (the archer reaches the flying front)
  el<HTMLElement>('#glStage [data-id="archer-2"]').click();
  expect(el('#glStage').querySelectorAll('.field-unit.enemy.reachable').length).toBeGreaterThan(0);
  el<HTMLElement>('#glStage [data-id="archer-2"]').click();
  expect(el('#glStage').querySelectorAll('.field-unit.reachable')).toHaveLength(0);

  // a hit floats its number over the target, and the rule row that held lights up
  await expect.poll(() => document.querySelectorAll('.float-num').length, { timeout: 15000 }).toBeGreaterThan(0);
  await expect
    .poll(() => document.querySelectorAll('#glParty .rule.flash').length, { timeout: 15000 })
    .toBeGreaterThan(0);

  // an elemental skill flies in its own color
  await expect
    .poll(() => document.querySelectorAll('.fx-shot.element-fire').length, { timeout: 15000 })
    .toBeGreaterThan(0);

  // the storm casts its area hit: its card shows the cast bar while it waits
  await expect
    .poll(() => document.querySelectorAll('#glStage .field-unit.enemy .bar.cast:not([hidden])').length, {
      timeout: 15000,
    })
    .toBeGreaterThan(0);

  // one battle with the result at once
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  expect(el('#glSeed').textContent).not.toBe('-');
  expect(el('#glResult').hidden).toBe(false);
  const result = el('#glResult').textContent ?? '';
  expect([t('outcome.win'), t('outcome.lose'), t('outcome.draw')].some(outcome => result.includes(outcome))).toBe(true);

  // every row shows how often its rule held in that battle; one under an always-hitting row stays at 0 and stands out
  expect(el('#glParty').querySelectorAll('.rule-hits')).toHaveLength(12);
  const never = el('#glParty .rule[data-member="0"][data-slot="2"] .rule-hits');
  expect(never.textContent).toBe(t('builder.hits', { n: '0' }));
  expect(never.classList.contains('zero')).toBe(true);

  // the build panel has the dungeon and the retreat row; the encounter row steps aside
  change('#glDungeon', 'forest');
  expect(el('#glEncounterRow').hidden).toBe(true);
  expect(el('#glDungeonFloors').hidden).toBe(false);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(5);
  expect(select('#glRetreat [data-role="when"]')).toBeTruthy();

  // turn back after floor 1, at level 5 with the focus preset
  change('#glLevel', '5');
  select('#glPreset').value = 'focus';
  el<HTMLButtonElement>('#glLoadPreset').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  el<HTMLButtonElement>('#glFight').click();

  // the dive returns after the first floor: the result and the lit retreat row show it
  expect(el('#glDiveResult').hidden).toBe(false);
  expect(el('#glRetreat .rule').classList.contains('hit')).toBe(true);
  const dive = el('#glDiveResult').textContent ?? '';
  expect(dive).toContain(t('dive.resultTitle'));
  expect(dive).toContain(t('dive.end.return'));
  expect(dive).toContain(t('dive.floorsTitle'));
  expect(el('#glDiveResult').querySelectorAll('.dive-trace')).toHaveLength(1);
  expect(el('#glDiveStatus').hidden).toBe(false);
  expect(el('#glDiveStatus').textContent).toContain(t('dive.held'));

  // a hundred dives give the three endings, the average depth and the distribution
  el<HTMLButtonElement>('#glBatch').click();
  expect(el('#glBatchResult').hidden).toBe(false);
  const batch = el('#glBatchResult').textContent ?? '';
  expect(batch).toContain(t('dive.batch.title'));
  expect(batch.toLowerCase()).toContain(t('dive.end.return'));
  expect(batch.toLowerCase()).toContain(t('dive.end.clear'));
  expect(batch.toLowerCase()).toContain(t('dive.end.wipe'));
  expect(batch).toContain(t('dive.batch.distribution'));
  expect(el('#glBatchResult').querySelectorAll('.dive-dist')).toHaveLength(6);

  // the arena lists its matches: the first is open, the rest wait behind a lock
  change('#glDungeon', 'arena');
  expect(el('#glEncounterRow').hidden).toBe(true);
  expect(el('#glLevelRow').hidden).toBe(true);
  expect(el('#glArena').hidden).toBe(false);
  expect(el('#glArenaMatches').querySelectorAll('.arena-match')).toHaveLength(15);
  const matchesBefore = el('#glArenaMatches').querySelectorAll<HTMLButtonElement>('.arena-match');
  expect(matchesBefore[0].disabled).toBe(false);
  expect(matchesBefore[1].disabled).toBe(true);
  expect(el('#glArenaMatches').querySelectorAll('.arena-match.locked')).toHaveLength(14);

  // the first build has the plain attack and two rules a character, and no flying part yet
  expect(el('#glParty').querySelectorAll('.member')).toHaveLength(3);
  expect(el('#glParty').querySelectorAll('.rule[data-member="0"]')).toHaveLength(2);
  expect(
    select('#glParty [data-member="1"][data-slot="0"][data-role="when"]').querySelector('option[value="flyingEnemy"]'),
  ).toBeFalsy();
  expect(el('#glArenaEnemies').querySelectorAll('.arena-row')).toHaveLength(2);
  expect(el('#glArenaEnemies .element-note.weak-to').textContent).toContain(t('element.wind'));

  // a rule that the arena starts with can be changed
  const when = select('#glParty [data-member="0"][data-slot="0"][data-role="when"]');
  when.value = 'selfHpBelow';
  when.dispatchEvent(new Event('change'));
  expect(when.value).toBe('selfHpBelow');

  // winning the first match shows the reward and opens the second
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult').hidden).toBe(false);
  // the mage carries an MP bar, colored apart from HP and the gauge; the swordsman has no MP to show
  expect(el('#glStage .field-unit[data-id^="mage"] .bar.mp')).toBeTruthy();
  expect(el('#glStage .field-unit[data-id^="swordsman"] .bar.mp')).toBeFalsy();
  const arenaResult = el('#glResult').textContent ?? '';
  expect(arenaResult).toContain(t('arena.resultTitle'));
  expect(arenaResult).toContain(t('arena.rewardWon', { parts: '' }));
  expect(arenaResult).toContain(t('condition.flyingEnemy'));
  const matchesAfter = el('#glArenaMatches').querySelectorAll<HTMLButtonElement>('.arena-match');
  expect(matchesAfter[0].classList.contains('won')).toBe(true);
  expect(matchesAfter[1].disabled).toBe(false);
  expect(matchesAfter[2].disabled).toBe(true);
  expect(
    select('#glParty [data-member="1"][data-slot="0"][data-role="when"]').querySelector('option[value="flyingEnemy"]'),
  ).toBeTruthy();
  // the new skill carries a NEW mark until it is put in a rule
  const flyingChoice = select('#glParty [data-member="1"][data-slot="0"][data-role="when"]').querySelector(
    'option[value="flyingEnemy"]',
  );
  expect(flyingChoice?.textContent).toContain(t('builder.new'));

  // the first win also shows the new part above the result: kind, name, explanation and one way to use it
  const reveal = el('#glResult .arena-reveal');
  expect(reveal.textContent).toContain(t('arena.partKind.condition'));
  expect(reveal.textContent).toContain(t('condition.flyingEnemy'));
  expect(reveal.textContent).toContain(describeCondition({ kind: 'flyingEnemy' }));
  expect(reveal.textContent).toContain(
    t('arena.reveal.example', {
      className: t('class.archer'),
      when: t('condition.flyingEnemy'),
      then: t('action.attack'),
    }),
  );

  // its build button puts the example in the archer's first empty row and closes the panel
  el<HTMLButtonElement>('#glResult .arena-reveal [data-build-example]').click();
  expect(el('#glResult .arena-reveal')).toBeFalsy();
  expect(select('#glParty [data-member="1"][data-slot="0"][data-role="when"]').value).toBe('flyingEnemy');
  expect(select('#glParty [data-member="1"][data-slot="0"][data-role="then"]').value).toBe('attack');
});

test('an interrupting shot stops a cast and shows the mark', async () => {
  change('#glDungeon', 'single');
  change('#glEncounter', 'gale');
  change('#glLevel', '5');
  change('#glParty [data-member="2"][data-slot="0"][data-role="when"]', 'castingEnemy');
  change('#glParty [data-member="2"][data-slot="0"][data-role="then"]', 'interruptShot');

  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect
    .poll(() => document.querySelectorAll('.effect-mark.interrupt').length, { timeout: 15000 })
    .toBeGreaterThan(0);
});
