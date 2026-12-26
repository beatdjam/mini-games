// The sealing, large and only while an altar stands: the four steps in their order, the one thing to do now, and two
// bars on the same scale of seconds. If the binding's bar is longer than what is left of the chant, it can be finished.
import { el, t } from '@engine/core/index.ts';
import { AMMO } from '../../data/ids.ts';
import { SEAL } from '../../data/tune.ts';
import { words } from '../../i18n/words.ts';
import { altarUse, sealStep, sealTune } from '../../logic/dive.ts';
import { flat, sameFloor } from '../../logic/geom.ts';
import { isOut } from '../../logic/watch.ts';
import { mindOf } from '../../logic/mind.ts';
import type { Game } from '../../logic/types.ts';
import { replay, setClass, setStyle, setText, setWidth } from './text.ts';

const SHADE_NEAR = 4.5; // m: a shade this close comes before the chant
const LOST_SEC = 10; // s without a change: the words come back for someone who knows them
const NO_HURRY: readonly Verb[] = ['wait', 'hold'];
const ROUNDS_LOW = 15; // of the chosen kind: fetching more comes before the luring
const HP_LOW = 40;
const SHORT = 2.2; // s: the binding is about to slip

export type Verb =
  | 'clear'
  | 'heal'
  | 'swap'
  | 'spare'
  | 'restock'
  | 'wait'
  | 'reels'
  | 'lure'
  | 'shoot'
  | 'rebind'
  | 'closer'
  | 'face'
  | 'chantNow'
  | 'hold';
// which of the four steps a verb belongs to: the rounds, the luring, the binding, the chant
const STEP_OF: Record<Verb, number> = {
  clear: 3, // (only while the anomaly is held: the shades are what breaks off a chant)
  heal: 1,
  swap: 0,
  spare: 0,
  restock: 0,
  wait: 1,
  reels: 1,
  lure: 1,
  shoot: 2,
  rebind: 2,
  closer: 3,
  face: 3,
  chantNow: 3,
  hold: 3,
};
const KEYS: Partial<Record<Verb, string>> = {
  clear: 'key.fire',
  heal: 'key.heal',
  shoot: 'key.fire',
  rebind: 'key.fire',
  chantNow: 'key.useHold',
  hold: 'key.useHold',
  spare: 'key.use',
};
const FIGHTS = ['walk', 'wind', 'strike'];
const LURE_KEYS = { mikaeri: '', yobigoe: 'key.bell', hikui: 'key.use' };

// it struck beside the altar, and backs away from its own blow for a while
const reelsFromBlow = (g: Game): boolean => mindOf(g).anomaly.dazeT > 0;
// null when nothing is to be done at an altar
export function verbNow(g: Game): Verb | null {
  const { anomaly: a, p, altar, chosen } = g;
  const step = sealStep(g);
  if (!step || !altar || !chosen.bind) return null;
  if (a.state === 'bound') {
    const left = a.bind / sealTune(g).hold;
    const rest = sealTune(g).chantSec - altar.chant;
    if (left < SHORT && rest > left && p.ammo === chosen.bind && p.mag > 0) return 'rebind';
    if (g.foes.some(f => FIGHTS.includes(f.state) && sameFloor(f, p) && flat(f, p) < SHADE_NEAR)) return 'clear';
    if (p.doing === 'chant') return 'hold';
    return step === 'near' ? 'closer' : step === 'face' ? 'face' : 'chantNow';
  }
  if (p.hp <= HP_LOW && p.bandages > 0) return 'heal';
  // what is in the gun comes first while the anomaly is within reach of the binding
  const rounds = p.reserve[chosen.bind] + (p.ammo === chosen.bind ? p.mag : 0);
  if (rounds === 0 || (step !== 'bind' && rounds <= ROUNDS_LOW)) {
    if (altarUse(g) === 'spare') return 'spare';
    if (altarUse({ ...g, p: { ...p, x: altar.x, y: altar.y, z: altar.z } }) === 'spare') return 'restock';
  }
  if (step === 'ammo') return 'swap';
  if (reelsFromBlow(g)) return 'reels';
  if (step === 'bind') return 'shoot';
  return isOut(g) ? 'lure' : 'wait';
}
export function verbText(g: Game, verb: Verb): string {
  const { bind } = g.chosen;
  return t(`seal.${verb}`, { name: bind ? words().seal[bind].name : '' });
}
function noteOf(g: Game, verb: Verb): string {
  const { kind } = g.chosen;
  if (!kind) return '';
  if (verb === 'clear') return t('seal.clearNote');
  if (verb === 'reels') return g.anomaly.bind >= 1 ? t('seal.kept', { n: Math.round(g.anomaly.bind) }) : '';
  if (verb === 'wait') return t('seal.waitNote');
  if (verb === 'lure') return t(`seal.lure-${kind}`);
  if (verb === 'shoot' && g.anomaly.open === 0) return t(`seal.gap-${kind}`);
  return '';
}
export interface SealPanel {
  // `known`: this player has sealed before, so the words come only after a while without a change. Returns whether
  // they are left out now
  draw: (g: Game, on: boolean, known: boolean, dt: number) => boolean;
  fed: (g: Game, gain: number) => void; // the binding grew by a shade that fell
}
export function createSealPanel(): SealPanel {
  const box = el('#seal');
  const steps = [...document.querySelectorAll<HTMLElement>('#seal ol li')];
  const key = el('#seal kbd');
  const word = el('#seal b');
  const note = el('#seal small');
  const bind = el('#seal .bind u i');
  const mark = el('#seal .bind s');
  const chant = el('#seal .chant u i');
  const bindSec = el('#seal .bind em');
  const chantSec = el('#seal .chant em');
  let stood = 0; // s without anything changing
  let last = '';
  return {
    fed(g, gain) {
      el('#seal .bind strong').textContent = t('seal.more', { n: (gain / sealTune(g).hold).toFixed(1) });
      replay(el('#seal .bind'), 'fed');
    },
    draw(g, on, known, dt) {
      const { altar, anomaly: a, chosen } = g;
      const verb = on ? verbNow(g) : null;
      if (!altar || !verb) {
        setClass(box, '');
        return false;
      }
      const now = `${verb} ${Math.round(a.bind / 4)} ${Math.round(altar.chant)}`;
      stood = now === last || NO_HURRY.includes(verb) ? stood + (NO_HURRY.includes(verb) ? 0 : dt) : 0;
      last = now;
      const bare = known && stood < LOST_SEC;
      const { hold, chantSec: whole } = sealTune(g);
      const span = Math.max(100 / hold, whole); // s: what the full width of both bars stands for
      const bound = a.state === 'bound';
      const left = a.bind / hold;
      const open = a.open > 0 && !bound;
      setClass(
        box,
        `on ${verb}${verb === 'rebind' ? ' short' : ''}${bound ? ' held' : ''}${open ? ' open' : ''}${bare ? ' bare' : ''}`,
      );
      steps.forEach((e, n) => setClass(e, n === STEP_OF[verb] ? 'now' : n < STEP_OF[verb] ? 'past' : ''));
      const digit = verb === 'swap' && chosen.bind ? String(AMMO.indexOf(chosen.bind) + 1) : '';
      const lure = verb === 'lure' && chosen.kind ? LURE_KEYS[chosen.kind] : '';
      const cap = digit || lure || KEYS[verb] || '';
      setText(key, digit || (cap && t(cap)));
      setStyle(key, 'display', cap ? '' : 'none');
      setText(word, verbText(g, verb));
      const away = Math.ceil(Math.hypot(altar.x - a.x, altar.z - a.z) - SEAL.field);
      const far = verb === 'lure' && isOut(g) && away > 0 ? t('seal.away', { n: away }) : '';
      setText(note, [noteOf(g, verb), far].filter(Boolean).join('　'));
      setStyle(el('#seal .bind u'), 'width', `${((100 / hold / span) * 100).toFixed(1)}%`);
      setStyle(el('#seal .chant u'), 'width', `${((whole / span) * 100).toFixed(1)}%`);
      setWidth(bind, a.bind / 100);
      setText(mark, t(open ? 'seal.open' : 'seal.stop'));
      setText(bindSec, bound ? t('seal.left', { n: left.toFixed(1) }) : `${Math.round(a.bind)}%`);
      const rest = Math.max(0, whole - altar.chant);
      setWidth(chant, rest / whole);
      setText(chantSec, t('seal.left', { n: rest.toFixed(1) }));
      return bare;
    },
  };
}
