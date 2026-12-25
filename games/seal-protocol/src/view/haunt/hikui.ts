// Hikui, "the light eater": a great moth of soot. It hangs in the air with a paper lantern for a belly, and every light
// How it moves. The shape comes from models/hikui.ts and can be swapped: only the names of the bones matter here.
import * as THREE from 'three';
import { clamp01, ease, lerp, look, Pace, SIDES, wander } from './look.ts';
import type { Body, Mood } from './body.ts';
import { Crowd, newGuise, placeRoot, Rig } from './rig.ts';
import { type V3 } from './sculpt.ts';
import { skin } from './skin.ts';
import { Tubes } from './tubes.ts';
import { HIKUI } from './models/hikui.ts';
import type { Model } from './body.ts';
const v = new THREE.Vector3();
const push = new THREE.Vector3();
const TONGUE = 22;

export function createHikui(model: Model = HIKUI): Body {
  const root = new THREE.Group();
  const rig = new Rig(model.bones);
  const crowd = new Crowd(model.shape(), model.bones.length, 1, skin(model.look));
  const threads = new Tubes(16, 9, 4, new THREE.MeshStandardMaterial({ color: 0x080707, roughness: 0.6 }), 0.4);
  const roots = Array.from({ length: threads.lines }, (_, i) => {
    const w = (i / threads.lines) * Math.PI * 2;
    threads.length[i] = look.rand(0.25, 0.62);
    threads.radius[i] = look.rand(0.0025, 0.005);
    return [Math.sin(w) * 0.09, -0.42, Math.cos(w) * 0.09] as V3;
  });
  const tongue = new Tubes(1, TONGUE, 6, new THREE.MeshStandardMaterial({ color: 0x0c0605, roughness: 0.25 }), 0.3);
  tongue.radius[0] = 0.0085;
  root.add(crowd.mesh, threads.mesh, tongue.mesh);
  const guise = newGuise(2.3);
  const pace = new Pace();
  let began = false;
  let fed = 0;
  let spread = 0.3;
  let gulp = 0;
  let drift = 0;

  const pose = (m: Mood): void => {
    const { a, t, dt } = m;
    const held = m.tight * (1 - m.calm);
    const free = 1 - Math.max(m.tight, m.calm);
    pace.step(a.x, a.z, a.yaw, dt);
    if (a.charge > fed + 0.02) gulp = 1;
    gulp = Math.max(0, gulp - dt * 1.4);
    fed = lerp(fed, clamp01(a.charge), ease(2.5, dt));
    drift = lerp(drift, clamp01(pace.speed / 3), ease(4, dt));
    const wide = a.state === 'hunt' ? 0.82 : 0.4;
    spread = lerp(
      spread,
      (m.strike > 0 ? 1.15 : lerp(wide, 1.05, m.open)) * free + held * 0.1,
      ease(m.strike > 0 ? 14 : 4, dt),
    );
    const size = 0.9 + fed * 0.32 + a.wrath * 0.12;
    const high = (Math.sin(t * 1.5) * 0.05 + 0.02) * free - held * 0.16 - m.calm * 0.3;
    placeRoot(rig, a.x, a.y + high, a.z, a.yaw, size);
    const beat = a.state === 'hunt' || m.strike > 0 ? 7.5 : 2.6;
    const flap =
      Math.sin(t * beat * Math.PI) * (0.2 + 0.12 * drift) * free +
      held * Math.sin(t * 41) * 0.13 +
      m.reel * Math.sin(t * 70) * 0.25;
    const late = Math.sin(t * beat * Math.PI - 0.9) * (0.24 + 0.14 * drift) * free + held * Math.sin(t * 37) * 0.1;
    const jolt = m.reel * 0.45;
    rig.turn(
      'body',
      -0.1 - drift * 0.3 + m.away.z * jolt - m.strike * 0.35 + m.calm * 0.25,
      held * wander(t * 6, 1) * 0.25,
      wander(t, 2) * 0.06 - m.away.x * jolt,
    );
    rig.turn(
      'head',
      0.1 + drift * 0.2 + wander(t * 1.4, 4) * 0.12 - m.calm * 0.5,
      wander(t * 0.9, 9) * 0.4 * free,
      held * wander(t * 9, 2) * 0.4,
    );
    const full =
      0.86 +
      fed * 0.42 +
      m.open * (0.14 + 0.05 * Math.sin(t * 9)) +
      gulp * 0.16 * Math.sin(gulp * 12) +
      Math.sin(t * 2.3) * 0.015;
    rig.size('belly1', full, 1 + fed * 0.12, full);
    rig.turn('belly1', 0.12 + drift * 0.45 + wander(t, 6) * 0.05, 0, wander(t * 1.2, 7) * 0.07 + fightOf(held, t));
    rig.turn('belly2', drift * 0.25 + wander(t, 8) * 0.06, 0, wander(t * 1.2, 3) * 0.08);
    for (const [side, k] of SIDES) {
      // folded wings hang back and down like a cloak, open ones stand out to the sides
      const back = (1 - spread) * 1.05;
      const down = (1 - spread) * 0.95;
      rig.turn(`wingA${side}`, 0, (-back + flap) * k, (-down + m.strike * 0.35) * k);
      rig.turn(`wingB${side}`, 0, (-back * 0.35 + late * 0.8) * k, -down * 0.35 * k);
      rig.turn(`wingC${side}`, 0, (-back * 0.2 + late) * k, -down * 0.2 * k);
      rig.turn(`hindA${side}`, 0.1, (-back * 0.6 + flap * 0.7) * k, (-down * 0.3 + spread * 0.12) * k);
      rig.turn(`hindB${side}`, 0.1 + late * 0.3, late * 0.6 * k, 0);
      rig.turn(
        `horn${side}`,
        wander(t * 2.2, k + 3) * 0.16 - drift * 0.4,
        0,
        wander(t * 1.8, k + 6) * 0.14 - held * 0.6 * k,
      );
      for (let i = 0; i < 2; i++) {
        const grab = m.strike;
        rig.turn(
          `leg${i}${side}`,
          grab * 1.1 + wander(t * 1.6, i + k) * 0.14,
          grab * 0.3 * k,
          (0.12 - held * 0.5) * k + grab * 0.3 * k,
        );
        rig.turn(`shin${i}${side}`, grab * 0.5 + 0.12 + wander(t * 1.9, i * 2 + k) * 0.18 + drift * 0.4, 0, -0.1 * k);
      }
    }
    rig.solve();
    const flicker = 0.88 + 0.12 * wander(t * 7, 1);
    guise.light = (0.1 + fed * 0.9 + gulp * 0.6) * flicker * (1 - m.calm);
  };
  const curl = (m: Mood): void => {
    // the tongue: coiled at rest, thrown out at the light it is after
    const out = clamp01(m.strike * 1.2 + m.open * 0.9 + (m.a.state === 'hunt' ? 0.22 : 0) + gulp * 0.8);
    let x = 0;
    let y = 0;
    let w = -0.35;
    for (let i = 0; i < TONGUE; i++) {
      rig.place('head', v, 0, -0.06 + y, -0.105 - x);
      tongue.lay(0, i, v.x, v.y, v.z);
      const gap = 0.032;
      x += Math.cos(w) * gap;
      y += Math.sin(w) * gap;
      w -= lerp(0.16 + i * 0.045, 0.02 + Math.sin(m.t * 6 + i * 0.5) * 0.06, out);
    }
    tongue.draw();
  };

  return {
    root,
    rig,
    guise,
    tall: model.tall,
    girths: model.girths,
    light: { color: 0xff9038, power: 0, at: new THREE.Vector3() },
    move(m) {
      pose(m);
      crowd.begin();
      crowd.add(rig, guise);
      crowd.end();
      for (let i = 0; i < threads.lines; i++) threads.root(i, rig.place('belly2', v, ...roots[i]));
      if (!began) threads.drop(m.floor + 0.02);
      else threads.carry();
      push.set(wander(m.t, 2), 0, wander(m.t, 5));
      const steps = began ? Math.min(3, Math.round(m.dt * 120)) : 20;
      for (let i = 0; i < steps; i++) threads.hang(1 / 120, m.floor + 0.01, push, 0.97);
      threads.draw();
      curl(m);
      const seen = guise.fade < 0.3 && guise.paper < 0.6;
      threads.mesh.visible = seen;
      tongue.mesh.visible = seen;
      this.light.power = guise.light * (1 - guise.fade);
      rig.place('belly2', this.light.at, 0, -0.1, -0.35);
      began = true;
    },
    dispose() {
      crowd.dispose();
      threads.dispose();
      tongue.dispose();
    },
  };
}
const fightOf = (held: number, t: number): number => held * Math.sin(t * 24) * 0.08;
