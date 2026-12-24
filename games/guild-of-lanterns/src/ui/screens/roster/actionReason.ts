// A roster button and the line that says why it cannot be pressed. The cards and the detail panel share it.
import { reasonNode, type ReasonLink } from '../../reasons.ts';

// A roster button with its reason line under it when the button cannot be pressed.
export function actionWithReason(
  button: HTMLButtonElement,
  reasonText: string | null,
  link: ReasonLink | readonly ReasonLink[] | null = null,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'roster-action';
  wrap.append(button);
  const reason = reasonNode(reasonText, link);
  if (reason) wrap.append(reason);
  return wrap;
}
