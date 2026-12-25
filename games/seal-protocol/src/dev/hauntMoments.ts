// The moments the haunt page can play. Each one moves the state the way the rules would.
import type { AmmoId, FoeKind, KindId } from '../data/ids.ts';
import type { FoeState } from '../logic/types.ts';
import type { World } from './haunt.ts';

export interface Moment {
  name: string;
  kind: KindId;
  start: (w: World) => void;
  tick?: (w: World, t: number, dt: number) => void;
}
const watch = (name: string, z: number, yaw = 0): Moment => ({
  name,
  kind: 'mikaeri',
  start({ g }) {
    Object.assign(g.anomaly, { x: 0.1, z, state: 'hunt', yaw: Math.PI + yaw, charge: 0 });
  },
  tick({ g }, t) {
    g.anomaly.charge = t > 0.4 ? 1 : 0;
  },
});
export const MOMENTS: Moment[] = [watch('mikaeri far', -12), watch('mikaeri mid', -6), watch('mikaeri close', -2.2)];
MOMENTS.push(watch('mikaeri turn', -4));
const pose = (
  name: string,
  kind: KindId,
  z: number,
  state: 'hunt' | 'roam' | 'strike',
  charge = 0,
  speed = 0,
): Moment => ({
  name,
  kind,
  start({ g }) {
    Object.assign(g.anomaly, {
      x: 0.1,
      z,
      state,
      yaw: Math.PI,
      charge,
      goal: state === 'roam' ? null : { x: 0, y: 0, z: 0 },
    });
  },
  tick({ g }, _t, dt) {
    g.anomaly.z += speed * dt;
  },
});
MOMENTS.push(
  pose('yobi far', 'yobigoe', -12, 'hunt'),
  pose('yobi mid', 'yobigoe', -5, 'hunt'),
  pose('yobi listen', 'yobigoe', -4, 'roam'),
  pose('yobi run', 'yobigoe', -9, 'hunt', 1, 2.5),
  pose('yobi strike', 'yobigoe', -2.4, 'strike'),
);
MOMENTS.push(
  pose('hikui far', 'hikui', -12, 'hunt', 0.5),
  pose('hikui mid', 'hikui', -5, 'hunt', 0.2),
  pose('hikui fed', 'hikui', -4, 'hunt', 1),
  pose('hikui roam', 'hikui', -4, 'roam', 0.4),
  pose('hikui strike', 'hikui', -2.6, 'strike', 0.8),
);
// shot at five rounds a second until it is bound, then left to run out
const bind = (name: string, kind: KindId, end: 'loose' | 'rage' | 'sealed', z = -4): Moment => ({
  name,
  kind,
  start({ g }) {
    Object.assign(g.anomaly, { x: 0.1, z, state: 'hunt', yaw: Math.PI, charge: kind === 'hikui' ? 0.7 : 0 });
  },
  tick({ g, say, shoot }, t, dt) {
    const a = g.anomaly;
    const was = t - dt;
    const crossed = (at: number): boolean => was < at && t >= at;
    if (t < 2.4) {
      if (Math.floor(t * 6) !== Math.floor(was * 6) && t > 0.4) {
        a.bind = Math.min(100, a.bind + 9);
        shoot(
          kind === 'hikui' ? 'iron' : kind === 'yobigoe' ? 'salt' : 'paper',
          { x: a.x, y: 1.3, z: a.z + 0.2 },
          'anomaly',
        );
      }
    }
    if (crossed(2.4)) {
      a.bind = 100;
      a.state = 'bound';
      a.stateT = 0;
      say({ type: 'anomaly', what: 'bound' });
      if (end === 'sealed') {
        g.altar = { x: 0, y: 0, z: a.z + 2.6, place: 'music', chant: 0, candles: false };
        say({ type: 'altar', place: 'music' });
        say({ type: 'chant', on: true });
        g.p.doing = 'chant';
        g.p.torch = false;
      }
    }
    if (t < 2.4) return;
    if (end === 'rage' && crossed(2.9)) {
      Object.assign(a, { state: 'hunt', stateT: 0, bind: 0, wrath: 0.4 });
      say({ type: 'anomaly', what: 'rage' });
      say({ type: 'wrong', slot: 'bind', was: 'salt' });
    }
    if (end === 'loose' && a.state === 'bound') {
      a.bind = Math.max(0, 100 - (t - 2.4) * 25);
      if (a.bind === 0) {
        Object.assign(a, { state: 'hunt', stateT: 0 });
        say({ type: 'anomaly', what: 'loose' });
      }
    }
    if (end === 'sealed') {
      if (g.altar) g.altar.chant = Math.min(12, (t - 2.4) * 4);
      if (crossed(5.4)) {
        Object.assign(a, { state: 'sealed', stateT: 0 });
        g.p.doing = 'none';
        say({ type: 'chant', on: false });
        say({ type: 'anomaly', what: 'sealed' });
      }
    }
  },
});
const come = (name: string, kind: KindId): Moment => ({
  name,
  kind,
  start({ g }) {
    Object.assign(g.anomaly, { x: 0.1, z: -5, state: 'sign' });
  },
  tick({ g, say }, t, dt) {
    if (t >= 0.5 && t - dt < 0.5) {
      g.anomaly.state = 'roam';
      say({ type: 'anomaly', what: 'appear' });
    }
    if (t >= 3 && t - dt < 3) {
      g.anomaly.state = 'gone';
      say({ type: 'anomaly', what: 'gone' });
    }
  },
});
const SEQUENCE: [number, FoeState][] = [
  [1.1, 'walk'],
  [2.4, 'wind'],
  [2.9, 'strike'],
  [3.5, 'walk'],
];
const fight = (name: string, kind: FoeKind, end: 'reel' | 'dead' | 'none'): Moment => ({
  name,
  kind: 'mikaeri',
  start({ foe }) {
    foe(kind, 0.2, -5.5, 'rise');
  },
  tick(w, t, dt) {
    const f = w.g.foes[0];
    const crossed = (at: number): boolean => t - dt < at && t >= at;
    for (const [at, state] of SEQUENCE) if (crossed(at) && f.state !== 'dead') w.turn(f, state);
    if (f.state === 'walk') f.z += dt * (kind === 'crawler' ? 1.9 : 1);
    const at = { x: f.x, y: kind === 'crawler' ? 0.5 : 1.3, z: f.z + 0.12 };
    if (kind === 'veil' && t > 1.4 && Math.floor(t * 8) !== Math.floor((t - dt) * 8) && f.shroud > 0) {
      f.shroud = Math.max(0, f.shroud - 0.09);
      w.shoot('iron', { x: f.x + Math.sin(t * 9) * 0.4, y: 1.2, z: f.z + 0.5 }, 'shroud');
    }
    if (end !== 'none' && crossed(3.8)) {
      w.shoot('salt', at, 'foe');
      w.turn(f, 'reel');
    }
    if (end === 'dead' && crossed(4.1)) {
      w.shoot('paper', { ...at, y: kind === 'crawler' ? 0.7 : 1.62 }, 'head');
      w.turn(f, 'dead');
    }
  },
});
MOMENTS.push(
  come('mikaeri come', 'mikaeri'),
  come('yobi come', 'yobigoe'),
  come('hikui come', 'hikui'),
  bind('mikaeri loose', 'mikaeri', 'loose'),
  bind('yobi loose', 'yobigoe', 'loose'),
  bind('hikui loose', 'hikui', 'loose'),
  bind('mikaeri rage', 'mikaeri', 'rage'),
  bind('yobi rage', 'yobigoe', 'rage'),
  bind('mikaeri sealed', 'mikaeri', 'sealed'),
  bind('yobi sealed', 'yobigoe', 'sealed'),
  bind('hikui sealed', 'hikui', 'sealed'),
  fight('shade', 'shade', 'dead'),
  fight('crawler', 'crawler', 'dead'),
  fight('veil', 'veil', 'dead'),
);

// a clip of each kind of round into the right wall, a window and the floor
const range = (name: string, ammo: AmmoId): Moment => ({
  name,
  kind: 'mikaeri',
  start() {},
  tick({ g, shoot }, t, dt) {
    g.p.yaw = 0;
    const n = Math.floor(t * 9);
    if (t < 0.3 || t > 2.2 || n === Math.floor((t - dt) * 9)) return;
    const z = -3.2 - (n % 5) * 0.45;
    const y = 1.1 + ((n * 7) % 5) * 0.16;
    const to = [
      { x: 1.62, y, z },
      { x: -1.7, y: y + 0.3, z: z - 0.4 },
      { x: ((n % 7) - 3) * 0.15, y: 0, z: z + 0.6 },
    ][n % 3];
    shoot(ammo, to, 'wall');
  },
});
MOMENTS.push(
  range('range ball', 'ball'),
  range('range salt', 'salt'),
  range('range iron', 'iron'),
  range('range paper', 'paper'),
  {
    name: 'bell far',
    kind: 'mikaeri',
    start() {},
    tick({ say }, t, dt) {
      if (t >= 0.3 && t - dt < 0.3) say({ type: 'bell', answer: 0.1 });
    },
  },
  {
    name: 'bell near',
    kind: 'mikaeri',
    start() {},
    tick({ say }, t, dt) {
      if (t >= 0.3 && t - dt < 0.3) say({ type: 'bell', answer: 1 });
    },
  },
  {
    name: 'pool',
    kind: 'mikaeri',
    start({ g }) {
      g.props.push({ id: 'pool', kind: 'pool', room: 'hall', what: 'pool', x: 0, y: 0, z: -3.4, done: false, need: 0 });
    },
    tick({ g, shoot }, t, dt) {
      if (t < 0.5 || t - dt >= 0.5) return;
      shoot('salt', { x: 0, y: 0.02, z: -3.4 }, 'pool');
      g.props[0].done = true;
    },
  },
);

// shot while on its guard, then lured and shot while it is open. `open` stands in for the value the rules will set.
const lure = (name: string, kind: KindId, state: 'hunt' | 'roam', z = -4.5): Moment => ({
  name,
  kind,
  start({ g }) {
    Object.assign(g.anomaly, { x: 0.1, z, state, yaw: Math.PI, charge: 0.4, open: 0 });
  },
  tick({ g, say, shoot }, t, dt) {
    const a = g.anomaly as World['g']['anomaly'] & { open?: number };
    const crossed = (at: number): boolean => t - dt < at && t >= at;
    if (kind === 'mikaeri') a.charge = t > 1.5 ? 1 : 0;
    if (crossed(1.5) || crossed(3.8)) {
      a.open = t < 2 ? 1 : 0;
      // the rules' own type gains these two words later
      say({ type: 'anomaly', what: (t < 2 ? 'open' : 'shut') as 'hunt' });
    }
    if (t > 0.5 && t < 3.6 && (t < 1.2 || t > 2.3) && Math.floor(t * 7) !== Math.floor((t - dt) * 7)) {
      if (a.open) a.bind = Math.min(95, a.bind + 10);
      shoot('paper', { x: a.x + Math.sin(t * 40) * 0.08, y: 1.25, z: a.z + 0.2 }, 'anomaly');
    }
  },
});
MOMENTS.push(
  lure('mikaeri open', 'mikaeri', 'hunt'),
  lure('yobi open', 'yobigoe', 'roam'),
  lure('hikui open', 'hikui', 'hunt'),
  lure('mikaeri open far', 'mikaeri', 'hunt', -14),
  lure('yobi open far', 'yobigoe', 'roam', -14),
  lure('hikui open far', 'hikui', 'hunt', -14),
);

// the heaviest frame there can be: eight residues, a bound anomaly, the altar at work and a gun that does not stop
MOMENTS.push({
  name: 'crowd',
  kind: 'yobigoe',
  start({ g, foe }) {
    Object.assign(g.anomaly, { x: 0, z: -5, state: 'bound', yaw: Math.PI, bind: 90 });
    g.altar = { x: 0, y: 0, z: -2.6, place: 'music', chant: 8, candles: false };
    g.p.doing = 'chant';
    const kinds: FoeKind[] = ['shade', 'crawler', 'veil'];
    for (let i = 0; i < 8; i++) foe(kinds[i % 3], -1.2 + (i % 3) * 1.2, -7 - i * 0.8);
  },
  tick({ g, shoot }, t, dt) {
    for (const f of g.foes) f.z += dt * 0.6;
    if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) shoot('iron', { x: 0, y: 1.2, z: -4.8 }, 'anomaly');
  },
});
