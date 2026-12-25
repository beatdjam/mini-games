// What haunts the school: the anomaly of this dive, the residues, the ropes that hold the anomaly, and its end.
// This file reads the state and turns it into moods; how each figure answers them is in its own file.
import * as THREE from 'three';
import type { Anomaly, AnomalyState } from '../../logic/types.ts';
import type { KindId } from '../../data/ids.ts';
import type { HauntView } from '../contract.ts';
import type { Body, Mood } from './body.ts';
import { createBinding, type Hold } from './binding.ts';
import { END } from './end.ts';
import { createFarewell } from './farewell.ts';
import { createFoes } from './foes.ts';
import { createHikui } from './hikui.ts';
import { clamp01, ease, lerp, step01 } from './look.ts';
import { createMikaeri } from './mikaeri.ts';
import { clock } from './skin.ts';
import { createYobigoe } from './yobigoe.ts';

const MAKE: Record<KindId, () => Body> = { mikaeri: createMikaeri, yobigoe: createYobigoe, hikui: createHikui };
// s to come out of the dark and to go back into it. Mikaeri is simply there.
const COME: Record<KindId, number> = { mikaeri: 0.35, yobigoe: 1.5, hikui: 1.1 };
const GO: Record<KindId, number> = { mikaeri: 0.7, yobigoe: 1.2, hikui: 0.9 };
const AWAY: AnomalyState[] = ['hidden', 'sign', 'gone'];
const HOLD = 0.05; // s a hit holds it still
const HOLD_GAP = 0.13; // s before the next hit may, so that a burst does not freeze it
const LAMP = 1.5;
// how far it has opened, 0..1; the rules set it while the anomaly is lured by its own rule
const openOf = (a: Anomaly & { open?: number }): number => clamp01(a.open ?? 0);
const WARM = 3; // frames drawn unseen at first, so that nothing has to be compiled when it appears

export function createHaunt(scene: THREE.Scene): HauntView {
  const foes = createFoes();
  const binding = createBinding();
  const farewell = createFarewell();
  const lamp = new THREE.PointLight(0xffffff, 0, 8, 2);
  scene.add(foes.root, binding.root, farewell.root, lamp);
  let body: Body | null = null;
  let kind: KindId | null = null;
  let frames = 0;
  let t = 0;
  let own = 0; // its own time, which a hit stops
  let fade = 1;
  let held = 0;
  let sinceHeld = 9;
  let shake = 0;
  let bound = -1;
  let ended = -1; // s since the sealing
  let roar = 0; // it has just torn itself loose
  let before: AnomalyState = 'hidden';
  // where it was last seen: it goes from there, although the rules may have put it elsewhere
  const now: Anomaly = {
    kind: 'mikaeri', x: 0, y: 0, z: 0, yaw: 0, state: 'hidden', stateT: 0, bind: 0, wrath: 0, charge: 0, goal: null,
  }; // prettier-ignore
  const hold: Hold = { bind: 0, bound: -1, calm: 0, t: 0, floor: 0 };
  let mood: Mood | null = null;

  return {
    update(g, dt) {
      t += dt;
      clock.value = t;
      frames++;
      foes.update(g, dt);
      const a = g.anomaly;
      if (kind !== a.kind || !body) {
        if (body) {
          scene.remove(body.root);
          body.dispose();
        }
        kind = a.kind;
        body = MAKE[a.kind]();
        scene.add(body.root);
        binding.clear();
        fade = 1;
        ended = -1;
        frames = 1;
      }
      const away = AWAY.includes(a.state);
      if (!away && AWAY.includes(before)) fade = Math.max(fade, 0.98);
      before = a.state;
      if (away) Object.assign(now, { state: a.state, stateT: a.stateT, bind: 0 });
      else Object.assign(now, a);
      if (a.state === 'sealed') ended = Math.max(ended, 0) + dt;
      else ended = -1;
      const over = ended >= 0;
      fade = clamp01(fade + (away ? dt / GO[a.kind] : -dt / COME[a.kind]));

      held -= dt;
      sinceHeld += dt;
      shake *= Math.exp(-14 * dt);
      const step = held > 0 ? 0 : dt;
      own += step;
      mood ??= { g, a: now, dt, t, tight: 0, reel: 0, strike: 0, open: 0, calm: 0, away: { x: 0, z: 0 }, floor: 0 };
      const m = mood;
      m.g = g;
      m.dt = step;
      m.t = own;
      m.floor = now.y;
      if (held <= 0) m.reel = Math.max(0, m.reel - dt * (a.state === 'reel' ? 1.6 : 3.4));
      m.strike = a.state === 'strike' ? step01(a.stateT, 0, 0.16) : Math.max(0, m.strike - dt * 2.6);
      roar = Math.max(0, roar - dt * 1.1);
      m.strike = Math.max(m.strike, step01(roar, 0, 0.5));
      bound = a.state === 'bound' || over ? Math.max(bound, 0) + dt : -1;
      m.tight = lerp(m.tight, bound >= 0 ? 0.6 + 0.4 * clamp01(a.bind / 100) : 0, ease(bound >= 0 ? 14 : 8, dt));
      m.calm = over ? step01(ended, 0.15, END.still) : 0;
      const open = away || over || bound >= 0 ? 0 : openOf(a);
      // it tears open at once and closes slower, so that the eye catches it
      m.open = lerp(m.open, open, ease(open > m.open ? 16 : 9, dt));
      const jitter = shake * (Math.sin(t * 260) > 0 ? 1 : -1);
      now.x += Math.cos(now.yaw) * jitter;
      now.z -= Math.sin(now.yaw) * jitter;

      const { guise } = body;
      guise.flash *= Math.exp(-22 * dt);
      guise.paper = over ? step01(ended, END.white[0], END.white[1]) : 0;
      guise.fade = over ? step01(ended, END.scatter[0], END.scatter[1]) : fade;
      guise.rise = over || !away ? 1 : -1;
      guise.open = m.open;
      guise.burn = over ? 1 : a.kind === 'hikui' ? 0.9 : 0.25;
      const seen = guise.fade < 1 || frames <= WARM;
      body.root.visible = seen;
      if (seen) body.move(m);

      hold.bind = over ? (ended < END.scatter[0] ? 1 : 0) : clamp01(now.bind / 100);
      hold.bound = over && ended > END.scatter[0] ? -1 : bound;
      hold.calm = m.calm;
      hold.t = t;
      hold.floor = now.y;
      if (over && ended - dt < END.scatter[0] && ended >= END.scatter[0]) binding.burst(false);
      if (!away || over) binding.update(body, hold, dt);
      else binding.clear();

      const shine = farewell.update(a.kind, now, over ? ended : -1, t);
      if (shine > 0) {
        lamp.color.setHex(0xbfd0ff);
        lamp.intensity = shine * 0.28;
        lamp.position.set(now.x - Math.sin(now.yaw) * 0.7, now.y + 1.5, now.z - Math.cos(now.yaw) * 0.7);
      } else {
        lamp.color.setHex(body.light.color);
        lamp.intensity = seen ? body.light.power * LAMP * (1 - guise.fade) * (1 - guise.paper) : 0;
        lamp.position.copy(body.light.at);
        if (m.open > 0.02) {
          // the light that falls out of it reaches the walls: seen from the far end of a corridor
          lamp.color.setHex(0xfff0d2);
          lamp.intensity = m.open * 0.75;
          body.rig.place(body.girths[1].bone, lamp.position, 0, 0, -0.55);
        }
      }
    },
    on(e) {
      foes.on(e);
      if (!mood || !body) return;
      if (e.type === 'shot' && e.hit === 'anomaly') {
        const dx = e.to.x - e.from.x;
        const dz = e.to.z - e.from.z;
        const l = Math.hypot(dx, dz) || 1;
        mood.away.x = (dx * Math.cos(now.yaw) - dz * Math.sin(now.yaw)) / l;
        mood.away.z = (dx * Math.sin(now.yaw) + dz * Math.cos(now.yaw)) / l;
        // on its guard a round only glances off; off its guard it bites, and the whole body answers
        const bites = mood.open > 0.1 || now.state === 'bound';
        if (!bites) {
          shake = Math.max(shake, 0.014);
          mood.reel = Math.min(1, mood.reel + 0.1);
          return;
        }
        if (sinceHeld > HOLD_GAP) {
          held = HOLD;
          sinceHeld = 0;
        }
        shake = 0.06;
        body.guise.flash = 0.28;
        mood.reel = Math.min(1.1, mood.reel + 0.5);
      }
      if (e.type !== 'anomaly') return;
      if (e.what === 'reel') mood.reel = 1.25;
      if (e.what === 'loose') binding.burst(false);
      if (e.what === 'rage') binding.burst(true);
      if (e.what === 'rage' || e.what === 'loose') {
        roar = e.what === 'rage' ? 1.3 : 0.7;
        shake = 0.08;
      }
    },
  };
}
