// The one line at the top left: what to do next
import { clockText, t } from '@engine/core/index.ts';
import { LEAVE } from '../../data/tune.ts';
import { words } from '../../i18n/words.ts';
import { missing } from '../../logic/seal.ts';
import type { Game } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import { verbNow } from './sealPanel.ts';

export function goalText(g: Game): string {
  const { bind, calm, place } = g.chosen;
  if (g.stage === 'enter') return t('goal.enter');
  if (g.stage === 'leave') return t('goal.leave');
  const lack = missing(g);
  if (lack === 'relic' && calm) return t('goal.relic', { relic: nameOf('calm', calm) });
  if (lack === 'altar' && place) return t('goal.altar', { place: nameOf('place', place) });
  if (lack || !bind) return t(g.altar ? 'goal.fix' : 'goal.search');
  const verb = verbNow(g);
  if (verb === 'lure') return t('goal.lure');
  if (verb === 'shoot' || verb === 'swap') return t('goal.bind', { seal: words().seal[bind].name });
  return t('goal.chant');
}
// `since`: the dive's time when the leaving began
export const goalNote = (g: Game, since: number): string =>
  g.stage === 'leave' ? t('goal.fall', { time: clockText(Math.max(0, Math.ceil(LEAVE.sec - (g.t - since)))) }) : '';
