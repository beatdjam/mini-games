// The chips on the screens: a member's skill names and the rule chips a fight's seat draws.
import { t } from '@engine/core/index.ts';
import { COMMON_ACTIONS, type ActionKind } from '../../data/gambits.ts';
import { describeAction } from '../describe.ts';

// The skills a member carries: the actions beyond the four every class has.
export function skillActions(actions: readonly ActionKind[]): ActionKind[] {
  return actions.filter(action => !COMMON_ACTIONS.includes(action));
}

// The member's skills as name chips. Each chip keeps its one-line effect in the title.
export function skillChips(
  actions: readonly ActionKind[],
  className: string,
  opponentCount: number,
): HTMLElement | null {
  const skills = skillActions(actions);
  if (skills.length === 0) return null;
  const box = document.createElement('span');
  box.className = className;
  for (const action of skills) {
    const chip = document.createElement('span');
    chip.className = 'skill-chip gl-chip';
    chip.dataset.skill = action;
    chip.textContent = t(`action.${action}`);
    chip.title = describeAction(action, opponentCount || undefined);
    box.append(chip);
  }
  return box;
}

export interface FightChipOptions {
  index: number;
  slot: number;
  text: string;
  title: string;
  count: number | null; // null leaves the count out, as the fixed last row has none
  lit: boolean;
}

// One rule on a fight card: the row's number and action, then how often it held. A chip with no uses and the one that
// just moved carry their own state classes.
export function fightChip({ index, slot, text, title, count, lit }: FightChipOptions): HTMLElement {
  const chip = document.createElement('span');
  chip.className = 'fight-chip gl-chip';
  chip.dataset.member = String(index);
  chip.dataset.slot = String(slot);
  if (count === null) chip.dataset.fallback = 'true';
  else chip.dataset.count = String(count);
  if (count === 0) chip.classList.add('gl-chip-zero');
  if (lit) chip.classList.add('gl-chip-run');
  // The chip keeps the row's number and action short; the whole sentence waits in its title.
  chip.title = title;
  const words = document.createElement('span');
  words.className = 'fight-chip-text';
  words.textContent = text;
  chip.append(words);
  if (count !== null) {
    const times = document.createElement('span');
    times.className = 'fight-chip-count';
    times.textContent = t('builder.hits', { n: String(count) });
    chip.append(times);
  }
  return chip;
}
