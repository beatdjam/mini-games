// The anomaly: its theme while it is near, and a sound for each thing it does. The theme follows its rule, so that a
// player who listens learns the rule: mikaeri falls silent the moment it is seen, yobigoe answers when it has heard,
// hikui swells with the light it eats.
import type { KindId } from '../data/ids.ts';
import type { Anomaly, AnomalyState, Game, GameEvent } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import type { SoundName } from './names.ts';
import { openOf } from './soon.ts';

type AnomalyWhat = Extract<GameEvent, { type: 'anomaly' }>['what'];
type Own = Exclude<AnomalyWhat, 'bound' | 'loose' | 'sealed'>; // what each kind does in its own voice
const VOICE: Record<KindId, Record<Own, SoundName>> = {
  mikaeri: {
    sign: 'mikaeriSign',
    appear: 'mikaeriAppear',
    hunt: 'mikaeriHunt',
    strike: 'mikaeriStrike',
    reel: 'mikaeriReel',
    gone: 'mikaeriGone',
    rage: 'mikaeriRage',
  },
  yobigoe: {
    sign: 'yobigoeFar',
    appear: 'yobigoeAppear',
    hunt: 'yobigoeStart',
    strike: 'yobigoeStrike',
    reel: 'yobigoeReel',
    gone: 'yobigoeGone',
    rage: 'yobigoeRage',
  },
  hikui: {
    sign: 'hikuiSign',
    appear: 'hikuiAppear',
    hunt: 'hikuiHunt',
    strike: 'hikuiStrike',
    reel: 'hikuiReel',
    gone: 'hikuiGone',
    rage: 'hikuiRage',
  },
};
// how much of the theme each state lets through
const PRESENCE: Record<AnomalyState, number> = {
  hidden: 0,
  sign: 0.3,
  roam: 0.75,
  hunt: 1,
  strike: 1,
  reel: 0.7,
  bound: 0,
  gone: 0,
  sealed: 0,
};
const OPEN: Record<KindId, SoundName> = { mikaeri: 'mikaeriOpen', yobigoe: 'yobigoeOpen', hikui: 'hikuiOpen' };
// s between two calls of yobigoe
const CALLS: Partial<Record<AnomalyState, readonly [number, number, SoundName]>> = {
  sign: [6, 11, 'yobigoeFar'],
  roam: [3.2, 5, 'yobigoeCall'],
  hunt: [1, 1.5, 'yobigoeHunt'],
};
const SEEN = 0.5; // mikaeri's `charge` above this: it is watched
const SURE = 0.45; // yobigoe's `charge` above this: it has heard something
const MOVING = 0.25; // m/s
const TOP_SPEED = 5; // m/s: the theme goes fastest at this
const BIND_WARN = 35; // the binding below this gives off warnings
const WARN_GAP = [0.32, 0.8] as const; // s between them, at the end and at the start

export function createHauntSound(desk: Desk): SoundPart {
  const { mix, rng } = desk;
  const creak = mix.loop('mikaeriMove');
  const breath = mix.loop('yobigoeBreath');
  const hum = mix.loop('hikuiHum');
  const wing = mix.loop('hikuiWing');
  const strain = mix.loop('bindStrain');
  let x = 0;
  let z = 0;
  let speed = 0; // m/s, smoothed
  let callT = 2;
  let charge = 0;
  let warnT = 0;

  const mikaeri = (g: Game, a: Anomaly, presence: number): void => {
    const seen = a.charge > SEEN;
    const h = desk.hear(g, a, 'mikaeriMove');
    const goes = Math.min(1, speed / TOP_SPEED);
    const on = !seen && speed > MOVING ? presence * (0.55 + 0.45 * goes) : 0;
    creak.set(on, { heard: h, rate: 0.75 + 0.6 * goes + 0.15 * a.wrath, tau: seen ? 0.006 : 0.05 });
  };
  const yobigoe = (g: Game, a: Anomaly, presence: number, dt: number): void => {
    breath.set(presence * 0.8, { heard: desk.hear(g, a, 'yobigoeBreath'), rate: 1 + 0.12 * a.charge });
    if (a.charge > SURE && charge <= SURE && presence > 0) {
      desk.mix.playApart(2, 'yobigoeHear', { heard: desk.hear(g, a, 'yobigoeHear') });
      callT = Math.max(callT, 0.9);
    }
    const calls = CALLS[a.state];
    if (!calls || presence === 0) return;
    callT = Math.min(callT, calls[1]) - dt;
    if (callT > 0) return;
    callT = rng.rand(calls[0], calls[1]);
    desk.at(g, a, calls[2], { rate: rng.rand(0.96, 1.04) * (1 + 0.1 * a.charge) });
  };
  const hikui = (g: Game, a: Anomaly, presence: number): void => {
    const fed = Math.max(0, Math.min(1, a.charge));
    const h = desk.hear(g, a, 'hikuiHum');
    // bigger is lower and louder
    hum.set(presence * (0.55 + 0.65 * fed), { heard: h, rate: 1 - 0.3 * fed });
    wing.set(presence * (0.3 + 0.7 * Math.min(1, speed / TOP_SPEED)) * (0.7 + 0.4 * fed), {
      heard: h,
      rate: 0.9 + 0.35 * Math.min(1, speed / TOP_SPEED) - 0.25 * fed,
    });
  };
  const binding = (g: Game, a: Anomaly, dt: number): void => {
    const held = a.state === 'bound';
    const left = Math.max(0, Math.min(1, a.bind / 100));
    strain.set(held ? 0.6 + 0.4 * (1 - left) : 0, {
      heard: desk.hear(g, a, 'bindStrain'),
      rate: 1 + 0.7 * (1 - left),
      tau: held ? 0.1 : 0.02,
    });
    if (!held || a.bind > BIND_WARN) {
      warnT = 0;
      return;
    }
    warnT -= dt;
    if (warnT > 0) return;
    const near = 1 - a.bind / BIND_WARN;
    warnT = WARN_GAP[1] + (WARN_GAP[0] - WARN_GAP[1]) * near;
    desk.at(g, a, 'bindWarn', { rate: 1 + 0.35 * near });
  };

  return {
    update: (g, dt) => {
      const a = g.anomaly;
      if (dt > 0) {
        const step = Math.hypot(a.x - x, a.z - z) / dt;
        // a jump across the building is not a run
        if (step < 20) speed += (step - speed) * Math.min(1, dt * 12);
      }
      x = a.x;
      z = a.z;
      // open, its theme breaks off: the silence lasts as long as the chance does
      const presence = openOf(a) > 0 ? 0 : PRESENCE[a.state];
      if (a.kind === 'mikaeri') mikaeri(g, a, presence);
      else if (a.kind === 'yobigoe') yobigoe(g, a, presence, dt);
      else hikui(g, a, presence);
      charge = a.charge;
      binding(g, a, dt);
    },
    on: (e, g) => {
      const a = g.anomaly;
      if (e.type === 'eaten') desk.at(g, e.at, 'eaten');
      else if (e.type === 'blink') mix.play('blink');
      else if (e.type === 'anomaly') {
        const { what } = e;
        if (what === 'open') desk.at(g, a, OPEN[a.kind]);
        else if (what === 'shut') desk.at(g, a, 'anomalyShut');
        else if (what === 'bound') mix.play('bindClose');
        else if (what === 'loose') desk.at(g, a, 'bindSnap');
        else if (what === 'sealed') mix.play('sealed');
        else desk.at(g, a, VOICE[a.kind][what], { rate: 1 - 0.1 * a.wrath });
      }
    },
    reset: () => {
      callT = 2;
      charge = 0;
      warnT = 0;
      speed = 0;
    },
  };
}
