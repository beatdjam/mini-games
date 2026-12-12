// One band of a member card: its short name, the numbers while it carries them, and the filled bar. HP, MP, spirit and
// the action gauge read the same way, so a band never asks the player to guess what it shows.

// The share of the bar to fill, as a percentage. A value without a maximum fills the whole bar, as the gauge does when
// a battle has not started.
export function barWidth(value: number | null, max: number | null): string {
  return value !== null && max ? `${Math.max(0, Math.min(1, value / max)) * 100}%` : '100%';
}

export function seatBar(
  kind: 'hp' | 'mp' | 'spirit',
  label: string,
  value: number | null,
  max: number | null,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'seat-bar';
  row.dataset.bar = kind;
  const name = document.createElement('span');
  name.className = kind === 'hp' ? 'seat-bar-name fight-hp-label' : 'seat-bar-name';
  name.textContent = label;
  row.append(name);
  if (value !== null && max !== null) {
    const amount = document.createElement('span');
    amount.className = kind === 'hp' ? 'seat-bar-value fight-hp-value' : 'seat-bar-value';
    amount.textContent = `${value} / ${max}`;
    row.append(amount);
  }
  const bar = document.createElement('div');
  bar.className = kind === 'hp' ? 'bar gl-bar gl-bar-hp hp' : `bar gl-bar ${kind}`;
  const fill = document.createElement('span');
  fill.style.width = barWidth(value, max);
  bar.append(fill);
  row.append(bar);
  return row;
}
