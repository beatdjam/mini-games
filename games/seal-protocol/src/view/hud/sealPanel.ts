// The sealing, large and only while an altar stands: one word for what to do, and two bars on the same scale of seconds.
// If the binding's bar is longer than what is left of the chant, the chant can be finished.
import { el, t } from '@engine/core/index.ts';
import { AMMO } from '../../data/ids.ts';
import { SEAL } from '../../data/tune.ts';
import { words } from '../../i18n/words.ts';
import { canChant, inField, missing } from '../../logic/seal.ts';
import type { Game } from '../../logic/types.ts';
import { isOpen } from './opening.ts';
import { setClass, setStyle, setText, setWidth } from './text.ts';

const SPAN = SEAL.chantSec; // s: the length of both bars
const HOLD_SPAN = 100 / SEAL.hold; // s: what a full binding lasts
const SHORT = 2.2; // s: the binding is about to slip
const SEEN = ['roam', 'hunt', 'strike', 'reel', 'bound'];

type Verb = 'shoot' | 'swap' | 'chantNow' | 'hold' | 'closer' | 'face' | 'lure';
const KEYS: Partial<Record<Verb, string>> = { shoot: 'key.fire', chantNow: 'key.useHold', hold: 'key.useHold' };

export function verbNow(g: Game): Verb {
  const { altar, anomaly: a, p, chosen } = g;
  if (!altar) return 'lure';
  const bound = a.state === 'bound';
  if (bound && p.doing === 'chant') return 'hold';
  if (bound && canChant(g)) return 'chantNow';
  if (bound) return Math.hypot(altar.x - p.x, altar.z - p.z) <= SEAL.chantReach ? 'face' : 'closer';
  if (!SEEN.includes(a.state) || !inField(g)) return 'lure';
  return chosen.bind && p.ammo !== chosen.bind ? 'swap' : 'shoot';
}
export function createSealPanel(): { draw: (g: Game, on: boolean) => void } {
  const box = el('#seal');
  const key = el('#seal kbd');
  const word = el('#seal b');
  const note = el('#seal small');
  const bind = el('#seal .bind u i');
  const chant = el('#seal .chant u i');
  const bindSec = el('#seal .bind em');
  const chantSec = el('#seal .chant em');
  setStyle(el('#seal .bind u'), 'width', `${(HOLD_SPAN / SPAN) * 100}%`);
  return {
    draw(g, on) {
      const { altar, anomaly: a, chosen } = g;
      const show = on && !!altar && !missing(g) && a.state !== 'sealed' && g.stage === 'seal';
      if (!show) return setClass(box, '');
      const verb = verbNow(g);
      const bound = a.state === 'bound';
      const left = a.bind / SEAL.hold;
      setClass(
        box,
        `on ${verb}${bound && left < SHORT ? ' short' : ''}${bound ? ' held' : ''}${isOpen(g) && !bound ? ' open' : ''}`,
      );
      const digit = verb === 'swap' && chosen.bind ? String(AMMO.indexOf(chosen.bind) + 1) : '';
      const cap = digit || (KEYS[verb] ? t(KEYS[verb]) : '');
      setText(key, cap);
      setStyle(key, 'display', cap ? '' : 'none');
      setText(
        word,
        verb === 'swap' && chosen.bind ? t('seal.swap', { name: words().seal[chosen.bind].name }) : t(`seal.${verb}`),
      );
      const away = Math.ceil(Math.hypot(altar.x - a.x, altar.z - a.z));
      const near = verb === 'lure' && SEEN.includes(a.state);
      setText(note, near ? t('seal.lureNote', { n: away }) : '');
      setWidth(bind, a.bind / 100);
      setText(bindSec, bound ? t('seal.left', { n: left.toFixed(1) }) : `${Math.round(a.bind)}%`);
      const rest = Math.max(0, SEAL.chantSec - altar.chant);
      setWidth(chant, rest / SPAN);
      setText(chantSec, t('seal.left', { n: rest.toFixed(1) }));
    },
  };
}
