// A rule chip opens its picker in place on a mouse, and a sheet of choices a finger can press on a touch screen. The
// build screen's rule rows and the dungeon's retreat rows share it.
import { t } from '@engine/core/index.ts';
import { isPortraitView } from '../layout.ts';

// The screen a rule's chip is pressed on: a finger (a coarse pointer), or a phone held upright.
function usesRuleSheet(): boolean {
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  return coarse || isPortraitView(window.innerWidth, window.innerHeight);
}

let sheet: HTMLElement | null = null;

export function openRulePart(part: HTMLElement, word: HTMLButtonElement, select: HTMLSelectElement): void {
  if (usesRuleSheet()) {
    openRuleSheet(part);
    return;
  }
  part.classList.add('open');
  // Focus moves to the select before the word hides: hiding the focused word first drops the focus to nowhere, and the
  // part's focusout then reads that as a click outside and closes the part at once.
  select.focus();
  word.hidden = true;
  try {
    (select as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
  } catch {
    // A browser that cannot open the list at once still shows the picker for a second press.
  }
}

export function closeRulePart(part: HTMLElement, word: HTMLButtonElement): void {
  // On a touch screen the sheet closes by a choice, the close button, or a press on the ground behind it. The chip's
  // focusout must not take it away before that press lands on the sheet.
  if (usesRuleSheet()) return;
  if (!part.classList.contains('open')) return;
  part.classList.remove('open');
  word.hidden = false;
}

// The touch sheet: the chips of one rule part, laid out as large buttons over the foot of the screen. A choice
// changes the hidden select and closes the sheet; a press outside it or on the close button leaves the value as it was.
function openRuleSheet(part: HTMLElement): void {
  closeRuleSheet();
  const selects = [...part.querySelectorAll<HTMLSelectElement>('select')].filter(select => !select.hidden);
  if (selects.length === 0) return;
  const root = document.createElement('div');
  root.className = 'rule-sheet';
  root.dataset.role = 'rule-sheet';
  const panel = document.createElement('div');
  panel.className = 'rule-sheet-panel gl-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  const choices = document.createElement('div');
  choices.className = 'rule-sheet-choices';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'rule-sheet-close gl-btn';
  close.dataset.role = 'rule-sheet-close';
  close.textContent = t('result.close');
  close.addEventListener('click', closeRuleSheet);
  for (const select of selects) appendSelectGroups(choices, select);
  panel.append(choices, close);
  root.append(panel);
  root.addEventListener('click', event => {
    if (event.target === root) closeRuleSheet();
  });
  document.body.append(root);
  sheet = root;
}

export function closeRuleSheet(): void {
  sheet?.remove();
  sheet = null;
}

function appendSelectGroups(box: HTMLElement, select: HTMLSelectElement): void {
  const groups = [...select.querySelectorAll<HTMLOptGroupElement>(':scope > optgroup')];
  if (groups.length > 0) {
    for (const group of groups) {
      appendChoiceGroup(box, group.label, [...group.querySelectorAll<HTMLOptionElement>('option')], select);
    }
    return;
  }
  appendChoiceGroup(box, select.dataset.sheetLabel ?? '', [...select.options], select);
}

function appendChoiceGroup(
  box: HTMLElement,
  label: string,
  options: HTMLOptionElement[],
  select: HTMLSelectElement,
): void {
  const group = document.createElement('div');
  group.className = 'rule-sheet-group';
  if (label) {
    const heading = document.createElement('div');
    heading.className = 'rule-sheet-label';
    heading.textContent = label;
    group.append(heading);
  }
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rule-sheet-choice gl-chip';
    button.dataset.role = 'rule-sheet-choice';
    button.dataset.value = option.value;
    button.textContent = option.textContent ?? option.value;
    if (option.value === select.value) {
      button.classList.add('selected');
      button.setAttribute('aria-pressed', 'true');
    }
    button.addEventListener('click', () => chooseSheetValue(select, option.value));
    group.append(button);
  }
  box.append(group);
}

function chooseSheetValue(select: HTMLSelectElement, value: string): void {
  closeRuleSheet();
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
