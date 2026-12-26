// Which talk the radio brings up when. Every one is said once in a dive, except the calls of the sealing.
import { ANOMALY } from '../../data/tune.ts';
import { sealTune } from '../../logic/dive.ts';
import { above, eyeOf, flat, sameFloor } from '../../logic/geom.ts';
import { sees } from '../../logic/space.ts';
import type { Game, GameEvent, Slot } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import { createDirections } from './directions.ts';
import { createMeetings } from './meetings.ts';
import { createSealCalls } from './sealCalls.ts';
import type { Radio } from './radio.ts';

const CHATS = ['chat1', 'chat2', 'chat3', 'chat4', 'chat5', 'chat6'];
const CHAT_QUIET = 38; // s without a word before the two chat
const CHAT_CALM = 14; // m: no shade nearer than this
const POOL_NEAR = 6;
const SIGN_NEAR = 6.5; // m
const HURT_AT = 45; // hp
const BELL_NEAR = 0.7;
const WRONG: Record<Slot, string> = { kind: 'wrongKind', bind: 'wrongBind', calm: 'wrongCalm', place: 'wrongPlace' };

export interface Calls {
  on: (e: GameEvent, g: Game) => void;
  reading: () => void; // the notebook was opened for the first time
  tick: (g: Game, dt: number) => void;
  reset: () => void;
}
export function createCalls(radio: Radio, sealedBefore: () => boolean): Calls {
  const said = new Set<string>();
  let leaveT = 0;
  const directions = createDirections(radio);
  const steps = createSealCalls((key, values) => once(key, values, true));
  const meetings = createMeetings((key, now) => once(key, {}, now));
  function once(key: string, values?: Record<string, string>, now = false): void {
    if (said.has(key)) return;
    said.add(key);
    radio.say(key, values, now);
  }
  function solved(slot: Slot, g: Game): void {
    const { kind, bind, calm, place } = g.chosen;
    if (kind && bind && calm && place && g.stage === 'search' && !said.has('ready') && !said.has('readyKind'))
      once(slot === 'kind' ? 'readyKind' : 'ready', { place: nameOf('place', place), kind: nameOf('kind', kind) });
    else if (slot === 'kind' && kind) once('kindSolved', { kind: nameOf('kind', kind) });
    else if (slot === 'bind' && bind) once('poolSolved', { seal: nameOf('bind', bind) });
  }
  const isCalm = (g: Game): boolean =>
    (g.anomaly.state === 'hidden' || g.anomaly.state === 'gone') &&
    !g.foes.some(f => f.state !== 'dead' && Math.hypot(f.x - g.p.x, f.z - g.p.z) < CHAT_CALM);
  // until the first sealing, what she notices near a clue is said once, so that the signs can be read later
  function noticing(g: Game): void {
    if (sealedBefore() || g.stage !== 'search' || !isCalm(g) || radio.quietFor() < 1) return;
    const near = (kind: string, far: number): boolean =>
      g.props.some(q => q.kind === kind && !q.done && sameFloor(q, g.p) && flat(q, g.p) < far);
    if (near('trace', SIGN_NEAR)) once('sign-trace');
    else if (near('pool', SIGN_NEAR)) once('sign-pool');
    else if (near('paper', SIGN_NEAR)) once('sign-paper');
  }
  function chat(g: Game): void {
    if (g.stage !== 'search' || radio.quietFor() < CHAT_QUIET || !isCalm(g)) return;
    const open = CHATS.filter(key => !said.has(key));
    // (which one comes is the dive's own, but not from its random source: the view never draws from that)
    if (open.length) once(open[(g.seed + said.size) % open.length]);
  }
  return {
    on(e, g) {
      meetings.on(e, g);
      switch (e.type) {
        case 'stage':
          if (e.stage === 'search') once('inside');
          break;
        case 'foe':
          if (e.what === 'rise') once('shade');
          break;
        case 'found':
          if (e.clue?.ruledOut) once(sealedBefore() ? 'firstClue' : 'firstClueBook');
          if (e.prop.kind === 'relic') once('relic');
          break;
        case 'solved':
          solved(e.slot, g);
          break;
        case 'bell':
          once(e.answer > BELL_NEAR ? 'bellNear' : 'bellFar');
          break;
        case 'taint':
          if (e.level > 0 && g.stage === 'search') once(`taint${e.level}`);
          break;
        case 'anomaly':
          if (e.what === 'bound' && sealedBefore()) radio.say('bound', {}, true);
          if (e.what === 'loose') radio.say('loose', {}, true);
          if (e.what === 'sealed') radio.say('sealed', {}, true);
          break;
        case 'shot':
          if (e.hit === 'shroud') once('veilHit', {}, true);
          if (e.hit === 'anomaly' && e.ammo === 'ball' && !g.altar) once('noEffect', {}, true);
          break;
        case 'wrong':
          radio.say(WRONG[e.slot], {}, true);
          break;
        case 'altar':
          once(sealedBefore() ? 'altar' : 'altarFirst', {}, true);
          break;
        case 'fed':
          once('fed');
          break;
        case 'dry':
          if (Object.values(g.p.reserve).every(n => n === 0)) once('noRounds', {}, true);
          break;
      }
    },
    reading: () => once('reading', {}, true),
    tick(g, dt) {
      meetings.tick(g, dt);
      directions.tick(g, isCalm(g), dt);
      noticing(g);
      if (g.stage === 'enter' && g.t > 1) once('enter');
      if (g.p.hp < HURT_AT && g.p.hp > 0 && g.p.bandages > 0) once('hurt');
      if (g.altar && g.altar.chant > sealTune(g).chantSec / 2) once('half');
      const pool = g.props.find(q => q.kind === 'pool' && !q.done && Math.abs(q.y - g.p.y) < ANOMALY.tall);
      if (pool && Math.hypot(pool.x - g.p.x, pool.z - g.p.z) < POOL_NEAR) once('pool');
      if (g.stage === 'leave') {
        leaveT += dt;
        if (leaveT > 9 && !sealedBefore()) once('watchman');
      }
      if (!sealedBefore()) steps.tick(g, dt);
      if (g.foes.some(f => f.kind === 'veil' && f.state === 'walk' && sees(g.school, eyeOf(g.p), above(f, 1))))
        once('veil');
      chat(g);
    },
    reset() {
      said.clear();
      leaveT = 0;
      directions.reset();
      steps.reset();
      meetings.reset();
    },
  };
}
