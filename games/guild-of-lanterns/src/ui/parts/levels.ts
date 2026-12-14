// A member's level, the thin band of experience it has gathered towards the next level, and the pace's name when it is
// not the normal one. A member at its cap shows the cap's word in place of the band. The roster's cards and the build
// screen's member card read the same way.
import { t } from '@engine/core/index.ts';
import { memberGrowth, memberLevelProgress, type GuildProgress } from '../../logic/arena.ts';

export function levelRow(progress: GuildProgress, id: string, className: string): HTMLElement {
  const path = memberLevelProgress(progress, id);
  const row = document.createElement('div');
  row.className = `level-row ${className}`;
  row.dataset.level = String(path.level);
  const level = document.createElement('span');
  level.className = 'level-tag';
  level.textContent = t('guild.memberLevel', { n: path.level });
  row.append(level);
  const kind = memberGrowth(progress, id);
  if (kind !== 'normal') {
    const growth = document.createElement('span');
    growth.className = 'level-growth';
    growth.textContent = t(`growth.${kind}`);
    row.append(growth);
  }
  if (path.atCap) {
    const cap = document.createElement('span');
    cap.className = 'level-cap';
    cap.textContent = t('guild.capReached');
    row.append(cap);
    return row;
  }
  const band = document.createElement('span');
  band.className = 'level-band';
  const fill = document.createElement('span');
  fill.style.width = `${Math.max(0, Math.min(1, path.into / path.need)) * 100}%`;
  band.append(fill);
  row.append(band);
  return row;
}
