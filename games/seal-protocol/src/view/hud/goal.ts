// The line at the top left: what to do next, and where
import { clockText, t } from '@engine/core/index.ts';
import { LEAVE } from '../../data/tune.ts';
import { words } from '../../i18n/words.ts';
import { missing } from '../../logic/seal.ts';
import type { Game } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import { type Aim, roundToTry } from './guide.ts';
import { roomNameFrom } from './rooms.ts';
import { verbNow } from './sealPanel.ts';

export function goalText(g: Game, aim: Aim | null): string {
  if (g.stage === 'leave') return t('goal.leave');
  if (aim) {
    const room = roomNameFrom(aim.room, g.p.y);
    if (aim.job === 'pool') {
      const round = roundToTry(g);
      return round ? t('goal.pool', { room, seal: words().seal[round].name }) : t('goal.supply');
    }
    if (aim.job === 'relic') return t('goal.relic', { room, relic: nameOf('calm', g.chosen.calm ?? '') });
    if (aim.job === 'altar') return t('goal.altar', { place: nameOf('place', g.chosen.place ?? '') });
    return t(`goal.${aim.job}`, { room });
  }
  const { bind } = g.chosen;
  if (missing(g) || !bind) return t(g.altar ? 'goal.fix' : 'goal.search');
  const verb = verbNow(g);
  if (verb === 'lure') return t('goal.lure');
  if (verb === 'shoot' || verb === 'swap') return t('goal.bind', { seal: words().seal[bind].name });
  return t('goal.chant');
}
// `since`: the dive's time when the leaving began
export const goalNote = (g: Game, since: number): string =>
  g.stage === 'leave' ? t('goal.fall', { time: clockText(Math.max(0, Math.ceil(LEAVE.sec - (g.t - since)))) }) : '';
