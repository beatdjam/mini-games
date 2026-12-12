// The small section heading above a list or a result: one line of the gold heading type, with the screen's own class.

export function heading(text: string, className: string, tag: 'div' | 'span' | 'h3' = 'div'): HTMLElement {
  const line = document.createElement(tag);
  line.className = className;
  line.textContent = text;
  return line;
}
