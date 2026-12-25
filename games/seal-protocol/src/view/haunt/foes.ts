// The residues: up to eight at once, one drawing call a kind. A blow is shown by the one who takes it: held still for a
// few frames and shaken, from wide to narrow.
import * as THREE from 'three';
import type { Foe, Game, GameEvent } from '../../logic/types.ts';
import type { FoeKind } from '../../data/ids.ts';
import type { Model } from './body.ts';
import { bump, clamp01, ease, footfall, lerp, look, Pace, SIDES, step01, wander } from './look.ts';
import { CRAWLER, SHADE, VEILED } from './models/person.ts';
import { Crowd, newGuise, placeRoot, Rig, type Guise } from './rig.ts';
import type { V3 } from './sculpt.ts';
import { skin } from './skin.ts';

const CAP = 14; // eight that live, and the last ones to fall
const FALL = 1.35; // s a fallen one takes to be gone
const MODELS: Record<FoeKind, Model> = { shade: SHADE, crawler: CRAWLER, veil: VEILED };

interface Figure {
  kind: FoeKind;
  rig: Rig;
  guise: Guise;
  pace: Pace;
  busy: boolean;
  id: number;
  now: Foe;
  t: number;
  dying: number; // s since it fell, -1 while it lives
  hold: number; // s it is still held by a hit
  shake: number;
  jolt: number;
  snap: number; // the head, thrown back
  ax: number; // which way the hit went, in its own axes
  az: number;
  seen: boolean;
}
export interface Foes {
  root: THREE.Group;
  update: (g: Game, dt: number) => void;
  on: (e: GameEvent) => void;
}

export function createFoes(): Foes {
  const root = new THREE.Group();
  const kinds: FoeKind[] = ['shade', 'crawler', 'veil'];
  const crowds = {} as Record<FoeKind, Crowd>;
  const figures: Figure[] = [];
  for (const kind of kinds) {
    const m = MODELS[kind];
    crowds[kind] = new Crowd(m.shape(), m.bones.length, CAP, skin(m.look));
    root.add(crowds[kind].mesh);
  }
  const blank = (kind: FoeKind): Foe => ({
    id: 0, kind, x: 0, y: 0, z: 0, yaw: 0, hp: 0, maxHp: 1, state: 'rise', stateT: 0, shroud: 1,
  }); // prettier-ignore
  const take = (f: Foe): Figure => {
    let s = figures.find(q => !q.busy && q.kind === f.kind);
    if (!s) {
      s = {
        kind: f.kind, rig: new Rig(MODELS[f.kind].bones), guise: newGuise(), pace: new Pace(), busy: true, id: 0,
        now: blank(f.kind), t: 0, dying: -1, hold: 0, shake: 0, jolt: 0, snap: 0, ax: 0, az: 0, seen: true,
      }; // prettier-ignore
      figures.push(s);
    }
    Object.assign(s, { busy: true, id: f.id, t: look.rand(0, 20), dying: -1, hold: 0, shake: 0, jolt: 0, snap: 0 });
    s.guise.seed = look.rand(0, 9);
    s.pace.fresh = true;
    return s;
  };

  const human = (s: Figure, dt: number): void => {
    const { rig, now: f, t } = s;
    const veil = s.kind === 'veil';
    const walk = clamp01(s.pace.speed * 1.4);
    const wind = f.state === 'wind' ? step01(f.stateT, 0, 0.32) : 0;
    const strike = f.state === 'strike' ? step01(f.stateT, 0, 0.09) * (1 - step01(f.stateT, 0.22, 0.5)) : 0;
    const swing = f.state === 'strike' ? step01(f.stateT, 0, 0.12) : 0;
    const stagger = f.state === 'reel' ? 1 - step01(f.stateT, 0.1, 0.55) : 0;
    const rise = f.state === 'rise' ? 1 - step01(f.stateT, 0, 1.0) : 0;
    const fall = s.dying >= 0 ? step01(s.dying, 0.05, 0.75) : 0;
    const sway = Math.sin((s.pace.far / 1.1) * Math.PI);
    const jolt = Math.min(1.3, s.jolt * 0.8 + stagger);
    const leg = MODELS[s.kind].bones[0].at[1];
    rig.move(
      'hips',
      sway * 0.03 * walk,
      -0.05 - Math.abs(sway) * 0.02 * walk - rise * leg * 1.7 - fall * leg * 0.66 - strike * 0.12,
      strike * -0.25 + wind * 0.1,
    );
    rig.turn('hips', s.az * jolt * 0.25 - fall * 0.35, sway * 0.12 * walk, -s.ax * jolt * 0.25);
    rig.turn(
      'spine',
      -0.16 + wind * 0.3 - strike * 0.55 + s.az * jolt * 0.45 - fall * 0.5 - rise * 0.5,
      wind * -0.3 + swing * 0.5 - s.ax * jolt * 0.4,
      wander(t, 1) * 0.05 - s.ax * jolt * 0.2,
    );
    rig.turn(
      'chest',
      -0.14 + wind * 0.28 - strike * 0.35 + s.az * jolt * 0.4 - fall * 0.4,
      wind * -0.35 + swing * 0.55,
      wander(t * 0.8, 2) * 0.06,
    );
    const twitch = Math.max(0, wander(t * 2.6, s.guise.seed) - 0.7) * 3;
    rig.turn(
      'neck',
      0.1 + s.snap * 0.7 * s.az + rise * 0.7 - fall * 0.5,
      0,
      twitch * 0.3 + wander(t * 0.6, 5) * 0.16 - s.snap * s.ax * 0.6,
    );
    rig.turn(
      'head',
      0.16 + s.snap * 0.7 * s.az - fall * 0.4 + wind * -0.2,
      wander(t * 0.7, 3) * 0.2,
      twitch * 0.5 + wander(t * 0.5, 8) * 0.22 - s.snap * s.ax * 0.5,
    );
    rig.solve();
    const low = f.state === 'rise' || s.dying >= 0 ? -1 : 0.075;
    for (const [side, k] of SIDES) {
      const odd = k > 0 ? 0 : 0.5;
      const [z, y] = footfall(s.pace.far, 0.26, odd, 0.1);
      const foot: V3 = [0.1 * k, low + y * walk, 0.02 - z * walk + (wind + strike) * (k > 0 ? 0.2 : -0.22)];
      if (low > 0) {
        rig.reach(`leg${side}`, `shin${side}`, `foot${side}`, foot, [0.1 * k, 0, -1]);
        rig.level(`foot${side}`, -y * 2.5, 0, 0);
      } else {
        rig.turn(`leg${side}`, fall * 1.5, 0, 0.1 * k);
        rig.turn(`shin${side}`, -fall * 2.2, 0, 0);
      }
      const shoulder = MODELS[s.kind].bones.find(b => b.name === 'armL')?.at[1] ?? 1.37;
      if (veil) {
        // both hands hold the rod up in front, until it is thrown aside for the blow
        const hand: V3 = [
          0.5 * k,
          shoulder + 0.2 - fall * 1.1 - rise * 1.6 + wind * 0.3 - strike * 0.5,
          -0.4 - strike * 0.35 + wind * 0.12,
        ];
        rig.reach(`arm${side}`, `fore${side}`, `hand${side}`, hand, [k, -0.6, 0.3]);
        continue;
      }
      const hang: V3 = [0.27 * k + sway * 0.02, shoulder - 0.62 + sway * 0.03 * k, -0.06 + sway * 0.13 * k * walk];
      const groping: V3 = [0.22 * k, shoulder - 0.12 + wander(t * 1.3, k + 3) * 0.08, -0.52];
      const near = f.state === 'walk' ? 0.35 : 0;
      const up: V3 = k > 0 ? [0.36, shoulder + 0.56, 0.22] : [-0.34, shoulder - 0.25, -0.35];
      const cut: V3 = k > 0 ? [-0.3, shoulder - 0.55, -0.62] : [-0.42, shoulder - 0.5, 0.15];
      const hand: V3 = [0, 0, 0];
      const loose = jolt;
      for (let i = 0; i < 3; i++) {
        hand[i] = lerp(hang[i], groping[i], near + rise);
        hand[i] = lerp(hand[i], up[i], wind);
        if (f.state === 'strike') hand[i] = lerp(up[i], cut[i], swing);
        hand[i] = lerp(hand[i], [0.5 * k, shoulder - 0.1, -0.45 * s.az][i], clamp01(loose));
        hand[i] = lerp(hand[i], [0.3 * k, 0.1, -0.35][i], fall);
      }
      rig.reach(`arm${side}`, `fore${side}`, `hand${side}`, hand, [0.6 * k, -0.2, 0.8]);
      rig.turn(`hand${side}`, 0.2 + wind * 0.6 * (k > 0 ? 1 : 0), 0, 0);
    }
    if (veil) {
      const [hipY, rodY] = [leg, MODELS.veil.bones.find(b => b.name === 'rod')?.at[1] ?? 1.7];
      rig.move(
        'rod',
        sway * 0.03 * walk,
        -rise * rodY * 1.15 - fall * hipY * 1.25 + wind * 0.26 - strike * 0.45,
        -strike * 0.35 + wind * 0.12 + s.jolt * 0.12 * s.az,
      );
      rig.turn(
        'rod',
        wind * 0.35 - strike * 0.7 + fall * 0.9,
        wander(t, 4) * 0.06 + s.ax * s.jolt * 0.2,
        wander(t * 0.8, 6) * 0.05 + jolt * 0.16 * s.ax + fall * 0.45,
      );
      rig.turn('hem', s.pace.speed * 0.16 - s.jolt * 0.3 * s.az + Math.sin(t * 1.7) * 0.03, 0, 0);
    }
    rig.solve();
    const g = s.guise;
    g.light = lerp(g.light, Math.max(wind, strike * 0.8, 0.05), ease(wind > 0 ? 16 : 6, dt));
  };

  const crawl = (s: Figure, dt: number): void => {
    const { rig, now: f, t } = s;
    const walk = clamp01(s.pace.speed);
    const wind = f.state === 'wind' ? step01(f.stateT, 0, 0.26) : 0;
    const leap = f.state === 'strike' ? bump(f.stateT, 0, 0.16, 0.6) : 0;
    const stagger = f.state === 'reel' ? 1 - step01(f.stateT, 0.1, 0.5) : 0;
    const rise = f.state === 'rise' ? 1 - step01(f.stateT, 0, 0.8) : 0;
    const fall = s.dying >= 0 ? step01(s.dying, 0, 0.45) : 0;
    const jolt = Math.min(1.3, s.jolt * 0.8 + stagger);
    const beat = Math.sin((s.pace.far / 0.56) * Math.PI);
    const leg = MODELS.crawler.bones[0].at[1];
    // the belly close to the floor, elbows and knees above the back
    const high = 0.46 - wind * 0.16 + leap * 0.55 - fall * 0.34 - rise * 0.8 + Math.abs(beat) * 0.03 * walk;
    rig.move('hips', 0, high - leg, 0.34 + wind * 0.16 - leap * 0.2);
    rig.turn('hips', -1.42 + leap * 0.5 + s.az * jolt * 0.3 - wind * 0.1, beat * 0.16 * walk, s.ax * jolt * -0.5);
    rig.turn('spine', -0.05 + leap * 0.3 + s.az * jolt * 0.3, 0, beat * 0.16 * walk);
    rig.turn('chest', -0.1 + leap * 0.3 - wind * 0.12, 0, -beat * 0.2 * walk);
    const roll = Math.sin(t * 0.7 + s.guise.seed) > 0.2 ? 0.9 : 0;
    rig.turn('neck', 0.75 + s.snap * 0.5 - fall * 0.7, 0, wander(t, 2) * 0.2);
    rig.turn(
      'head',
      0.62 + wind * 0.25 + s.snap * 0.6 - fall * 0.5,
      wander(t * 2.2, 5) * 0.25,
      roll + Math.max(0, wander(t * 3, 9) - 0.6) * 2,
    );
    rig.solve();
    for (const [side, k] of SIDES) {
      const odd = k > 0 ? 0 : 0.5;
      const [hz, hy] = footfall(s.pace.far, 0.24, odd, 0.12);
      const [fz, fy] = footfall(s.pace.far, 0.24, odd + 0.5, 0.1);
      const under = rise > 0 ? -rise * 0.8 : 0;
      const hand: V3 = [
        lerp(0.4, 0.2, leap) * k,
        lerp(0.06 + hy * walk, 0.95, leap) + under,
        lerp(-0.42 - hz * walk + wind * 0.22, -1.05, leap),
      ];
      const foot: V3 = [0.34 * k, lerp(0.07 + fy * walk, 0.45, leap) + under, lerp(0.42 - fz * walk, 0.9, leap)];
      if (fall > 0) {
        hand[0] += 0.3 * k * fall;
        foot[0] += 0.25 * k * fall;
      }
      rig.reach(`arm${side}`, `fore${side}`, `hand${side}`, hand, [0.9 * k, 1, 0.35]);
      rig.level(`hand${side}`, 1.35 * (1 - leap), 0.25 * k, 0);
      rig.reach(`leg${side}`, `shin${side}`, `foot${side}`, foot, [0.9 * k, 1, -0.3]);
      rig.level(`foot${side}`, 0.35, 0.3 * k, 0);
    }
    s.guise.light = lerp(s.guise.light, Math.max(wind, leap, 0.05), ease(16, dt));
  };

  const draw = (s: Figure, dt: number): void => {
    const held = s.hold > 0;
    s.hold -= dt;
    const own = held ? 0 : dt;
    s.t += own;
    s.shake *= Math.exp(-13 * dt);
    if (!held) {
      s.jolt *= Math.exp(-7 * dt);
      s.snap *= Math.exp(-6 * dt);
    }
    s.guise.flash *= Math.exp(-24 * dt);
    const f = s.now;
    s.pace.step(f.x, f.z, f.yaw, own);
    if (s.dying >= 0) s.dying += own;
    if (s.kind === 'crawler') crawl(s, own);
    else human(s, own);
    const fast = Math.sin(s.shake * 900 + s.t * 260) > 0 ? 1 : -1;
    placeRoot(s.rig, f.x + Math.cos(f.yaw) * s.shake * fast, f.y, f.z - Math.sin(f.yaw) * s.shake * fast, f.yaw);
    s.guise.tear = 1 - f.shroud;
    s.guise.burn = 1;
    if (s.dying >= 0) s.guise.fade = step01(s.dying, 0.12, FALL);
    else s.guise.fade = f.state === 'rise' ? 0.55 * (1 - step01(f.stateT, 0.1, 0.9)) : 0;
    s.guise.rise = s.dying >= 0 ? 1 : -1;
    crowds[s.kind].add(s.rig, s.guise);
    if (s.dying > FALL) s.busy = false;
  };

  return {
    root,
    update(g, dt) {
      for (const s of figures) s.seen = false;
      for (const f of g.foes) {
        let s = figures.find(q => q.busy && q.id === f.id && q.kind === f.kind);
        if (!s) {
          if (f.state === 'dead') continue;
          s = take(f);
        }
        s.seen = true;
        if (s.dying < 0) Object.assign(s.now, f);
        if (f.state === 'dead' && s.dying < 0) s.dying = 0;
      }
      for (const kind of kinds) crowds[kind].begin();
      for (const s of figures) {
        if (!s.busy) continue;
        if (!s.seen && s.dying < 0) s.dying = 0;
        draw(s, dt);
      }
      for (const kind of kinds) crowds[kind].end();
    },
    on(e) {
      if (e.type !== 'shot' || !['foe', 'head', 'shroud'].includes(e.hit)) return;
      let hit: Figure | null = null;
      let least = 1.6;
      for (const s of figures) {
        if (!s.busy) continue;
        const d = Math.hypot(s.now.x - e.to.x, s.now.z - e.to.z);
        if (d < least) {
          least = d;
          hit = s;
        }
      }
      if (!hit) return;
      const strong = e.hit === 'head' ? 1.6 : e.hit === 'shroud' ? 0.6 : 1;
      const dx = e.to.x - e.from.x;
      const dz = e.to.z - e.from.z;
      const l = Math.hypot(dx, dz) || 1;
      const { yaw } = hit.now;
      // its own axes: x to its right, z behind it; leaning back is a turn towards +z
      hit.ax = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / l;
      hit.az = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / l;
      hit.hold = Math.max(hit.hold, 0.045 * strong);
      hit.shake = Math.max(hit.shake, 0.045 * strong);
      hit.jolt = Math.min(1.4, hit.jolt + 0.55 * strong);
      hit.guise.flash = 0.55 * strong;
      if (e.hit === 'head') hit.snap = 1.5;
    },
  };
}
