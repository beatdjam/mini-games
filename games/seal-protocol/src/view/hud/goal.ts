// The line at the top left: what to do next, and where
import { clockText, t } from '@engine/core/index.ts';
import { LEAVE } from '../../data/tune.ts';
import { words } from '../../i18n/words.ts';
import { missing } from '../../logic/seal.ts';
import type { Game } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import { type Aim, jobNow, roundToTry } from './guide.ts';
import { roomName } from './rooms.ts';
import { verbNow } from './sealPanel.ts';

export function goalText(g: Game, aim: Aim | null): string {
  if (aim) return t('goal.first', { room: roomName(aim.room) });
  const job = jobNow(g);
  if (job === 'pool') return t(roundToTry(g) ? 'goal.pool' : 'goal.supply');
  if (job === 'relic') return t('goal.relic', { relic: nameOf('calm', g.chosen.calm ?? '') });
  if (job === 'altar') return t('goal.altar', { place: nameOf('place', g.chosen.place ?? '') });
  if (job) return t(`goal.${job}`);
  if (missing(g)) return t(g.altar ? 'goal.fix' : 'goal.search');
  const verb = verbNow(g);
  if (!verb) return '';
  const { bind } = g.chosen;
  return t(`goal.${verb}`, { seal: bind ? words().seal[bind].name : '' });
}
// `since`: the dive's time when the leaving began
export const goalNote = (g: Game, since: number): string =>
  g.stage === 'leave' ? t('goal.fall', { time: clockText(Math.max(0, Math.ceil(LEAVE.sec - (g.t - since)))) }) : '';
