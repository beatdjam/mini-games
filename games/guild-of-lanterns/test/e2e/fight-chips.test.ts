import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { fiveSlotGuild } from '../fixtures.ts';
import { bootPage, noScroll, openLeague, select, selectMember, setAllRules, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(fiveSlotGuild());
});

test('five plan rows on each member keep every chip inside the member cards', async () => {
  openLeague('deep');
  for (let member = 0; member < 4; member++) setAllRules(member, 'alwaysSelf', 'guard');
  expect(el('#glParty').querySelectorAll('.rule[data-member="0"]')).toHaveLength(5);

  // Read the full sentence from the builder before the cards turn it into a short chip.
  selectMember(0);
  const when = select('#glParty [data-member="0"][data-slot="0"][data-role="when"]').selectedOptions[0]?.textContent;
  const then = select('#glParty [data-member="0"][data-slot="0"][data-role="then"]').selectedOptions[0]?.textContent;
  const sentence = `${when ?? ''} ${t('builder.ruleArrow')} ${then ?? ''}`;

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const block = el('#glFightSeats').getBoundingClientRect();
  const cards = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.seat[data-id]')];
  expect(cards).toHaveLength(4);
  for (const card of cards) {
    const cardBox = card.getBoundingClientRect();
    const chips = [...card.querySelectorAll<HTMLElement>('.fight-chip[data-count]')];
    expect(chips).toHaveLength(5);
    for (const [slot, chip] of chips.entries()) {
      expect(chip.title).toBe(sentence);
      expect(chip.querySelector('.fight-chip-text')?.textContent).toBe(`${slot + 1} ${then ?? ''}`);

      const box = chip.getBoundingClientRect();
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
      for (const frame of [cardBox, block]) {
        expect(box.left).toBeGreaterThanOrEqual(frame.left - 0.5);
        expect(box.top).toBeGreaterThanOrEqual(frame.top - 0.5);
        expect(box.right).toBeLessThanOrEqual(frame.right + 0.5);
        expect(box.bottom).toBeLessThanOrEqual(frame.bottom + 0.5);
      }
    }
    // The fixed last row keeps its own chip beside the numbered rows, with no count.
    const fallback = card.querySelector<HTMLElement>('.fight-chip[data-fallback]');
    expect(fallback?.querySelector('.fight-chip-text')?.textContent).toBe(
      `${t('builder.ruleOther')} ${t('action.attack')}`,
    );
    expect(fallback?.querySelector('.fight-chip-count')).toBeNull();
  }
  noScroll(el('.fight-seats'), 'member cards');
});
