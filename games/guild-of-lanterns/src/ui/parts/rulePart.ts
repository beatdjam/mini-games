// A rule chip opens its picker in place and closes again once the picker loses focus. The build screen's rule rows
// and the dungeon's retreat rows share it.
export function openRulePart(part: HTMLElement, word: HTMLButtonElement, select: HTMLSelectElement): void {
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
  if (!part.classList.contains('open')) return;
  part.classList.remove('open');
  word.hidden = false;
}
