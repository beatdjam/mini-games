// The one-line reasons a button cannot be pressed: a shortage of money, materials or roster places, and the fixed
// reasons of the guild's other disabled controls.
import { t } from '@engine/core/index.ts';

// How many of a resource are missing, or null when what the guild holds covers the price.
export function shortfallReason(kind: 'money' | 'materials', have: number, need: number): string | null {
  const short = Math.ceil(need - have);
  if (short <= 0) return null;
  return t(kind === 'money' ? 'reason.moneyShort' : 'reason.materialsShort', { n: short });
}

// Whether the roster is full, naming how many places are in use out of its cap.
export function rosterFullReason(count: number, cap: number): string | null {
  if (count < cap) return null;
  return t('reason.rosterFull', { have: count, cap });
}

export interface LackInput {
  money?: { have: number; need: number };
  materials?: { have: number; need: number };
  roster?: { count: number; cap: number };
}

// The reason line for every shortage the button faces, in the order money, materials, roster, joined into one line.
export function shortageReason(lack: LackInput): string | null {
  const parts = [
    lack.money ? shortfallReason('money', lack.money.have, lack.money.need) : null,
    lack.materials ? shortfallReason('materials', lack.materials.have, lack.materials.need) : null,
    lack.roster ? rosterFullReason(lack.roster.count, lack.roster.cap) : null,
  ];
  const lines = parts.filter((part): part is string => part !== null);
  return lines.length > 0 ? lines.join(t('list.sep')) : null;
}

// The small line under or beside a disabled button. It carries the text itself, not a hover title.
export function reasonNode(reason: string | null | undefined): HTMLElement | null {
  if (!reason) return null;
  const line = document.createElement('span');
  line.className = 'disabled-reason';
  line.dataset.disabledReason = '';
  line.textContent = reason;
  return line;
}
