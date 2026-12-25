// Mikaeri, "looking back": a tall woman in mourning whose body always stands with its back to you, and whose face is on
// How it moves. The shape comes from models/mikaeri.ts and can be swapped: only the names of the bones matter here.
import * as THREE from 'three';
import { clamp01, look, wander } from './look.ts';
import type { Body, Mood } from './body.ts';
import { Crowd, newGuise, placeRoot, Rig } from './rig.ts';
import { mix, type V3 } from './sculpt.ts';
import { skin } from './skin.ts';
import { Tubes } from './tubes.ts';
import { MIKAERI } from './models/mikaeri.ts';
import type { Model } from './body.ts';
// How she may stand. Hands are where they reach in her own axes, -z towards you.
interface Stand {
  drop: number; // m the hips sink
  hips: V3;
  spine: V3;
  chest: V3;
  neck: V3;
  head: V3;
  handL: V3;
  handR: V3;
  pole: number; // -1: the elbows bend the way they should not
  grip: number; // 0 open .. 1 curled
  eyes: number; // 1 a slit .. 3.4 staring
  mouth: number;
}
const STANDS: Stand[] = [
  {
    drop: 0, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0.03, 0, 0], neck: [0, 0, 0], head: [0, 0, 0],
    handL: [-0.3, 0.86, 0.06], handR: [0.3, 0.86, 0.06], pole: 1, grip: 0.15, eyes: 1, mouth: 1,
  },
  {
    drop: 0, hips: [0, 0.12, 0], spine: [0, 0.1, 0.05], chest: [0, 0.12, 0.1], neck: [0, 0, 0.42], head: [0.05, 0, 0.62],
    handL: [-0.32, 0.8, 0.1], handR: [0.28, 0.9, -0.08], pole: 1, grip: 0.2, eyes: 1.5, mouth: 1.2,
  },
  {
    drop: 0.02, hips: [0, -0.15, 0], spine: [-0.1, -0.1, 0], chest: [-0.12, -0.2, 0], neck: [-0.2, 0.15, -0.1],
    head: [0.36, 0.1, -0.24], handL: [-0.3, 0.84, 0.08], handR: [0.2, 1.42, -0.62], pole: -1, grip: -0.1, eyes: 2, mouth: 1.4,
  },
  {
    drop: 0.05, hips: [-0.2, 0, 0], spine: [-0.42, 0, 0.05], chest: [-0.46, 0.05, 0], neck: [-0.35, 0, 0],
    head: [1.15, 0, 0.12], handL: [-0.36, 0.42, -0.4], handR: [0.4, 0.38, -0.32], pole: -1, grip: 0.1, eyes: 2.5, mouth: 1.8,
  },
  {
    drop: 0.46, hips: [-0.12, 0.3, 0], spine: [-0.3, -0.1, 0.1], chest: [-0.3, -0.1, 0], neck: [-0.1, 0, 0.2],
    head: [0.6, 0, 0.75], handL: [-0.3, 0.2, -0.45], handR: [0.42, 0.24, -0.3], pole: -1, grip: 0, eyes: 2.8, mouth: 2.4,
  },
  {
    drop: -0.06, hips: [-0.06, 0, 0], spine: [-0.16, 0, 0], chest: [-0.2, 0, 0], neck: [-0.42, 0, 0], head: [0.6, 0, -0.18],
    handL: [-0.46, 1.62, -0.42], handR: [0.46, 1.52, -0.5], pole: -1, grip: -0.15, eyes: 3.4, mouth: 5,
  },
]; // prettier-ignore

const STRANDS = 26;
const v = new THREE.Vector3();
const push = new THREE.Vector3();

export function createMikaeri(model: Model = MIKAERI): Body {
  const root = new THREE.Group();
  const rig = new Rig(model.bones);
  const crowd = new Crowd(model.shape(), model.bones.length, 1, skin(model.look));
  const hair = new Tubes(
    STRANDS,
    9,
    4,
    new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.4, metalness: 0 }),
    0.1,
  );
  const roots = Array.from({ length: STRANDS }, (_, i) => {
    const w = (i / (STRANDS - 1) - 0.5) * 5.2;
    hair.length[i] = look.rand(0.55, 1.35);
    hair.radius[i] = look.rand(0.0012, 0.0026);
    return [Math.sin(w) * 0.09, 0.1 + look.rand(-0.03, 0.05), Math.cos(w) * 0.1 + 0.01];
  });
  root.add(crowd.mesh, hair.mesh);
  const guise = newGuise(1.7);
  let stand = 0;
  let travelled = 0;
  let lastX = 0;
  let lastZ = 0;
  let began = false;
  let watched = false;
  let unseen = 0;
  let shiver = 0;

  const take = (s: Stand, m: Mood): void => {
    const held = m.tight * (1 - m.calm);
    const fight = held * Math.sin(m.t * 31) * 0.05 + m.reel * Math.sin(m.t * 90) * 0.06;
    const slump = m.calm;
    const n = (x: number): number => x * (1 - slump);
    rig.move('hips', 0, -s.drop * (1 - slump) - slump * 0.02, 0);
    rig.turn('hips', n(s.hips[0]), n(s.hips[1]), n(s.hips[2]));
    const jolt = m.reel * 0.4;
    rig.turn('spine', n(s.spine[0]) + m.away.z * jolt, n(s.spine[1]) + fight, n(s.spine[2]) - m.away.x * jolt);
    rig.turn('chest', n(s.chest[0]) + m.away.z * jolt, n(s.chest[1]) - fight * 2, n(s.chest[2]) - m.away.x * jolt);
    rig.turn('neck1', n(s.neck[0]) * 0.5, n(s.neck[1]) * 0.5 + fight, n(s.neck[2]) * 0.5);
    rig.turn('neck2', n(s.neck[0]) * 0.5, n(s.neck[1]) * 0.5, n(s.neck[2]) * 0.5 + fight * 3);
    const quiver = held * wander(m.t * 9, 3) * 0.5;
    rig.turn('head', n(s.head[0]) + slump * -0.5 + m.away.z * jolt, n(s.head[1]) + quiver, n(s.head[2]) + quiver * 0.7);
    const squash = 1 - Math.max(0, s.drop) * 0.95;
    rig.turn('skirt1', -n(s.hips[0]), 0, 0);
    rig.size('skirt1', 1 + Math.max(0, s.drop) * 0.35, squash, 1 + Math.max(0, s.drop) * 0.5);
    rig.turn('skirt2', shiver * 0.04, 0, wander(m.t, 1) * 0.02);
    rig.size('eyeL', 1 + (s.eyes - 1) * 0.12, mix(s.eyes, 0.7, slump), 1);
    rig.size('eyeR', 1 + (s.eyes - 1) * 0.12, mix(s.eyes, 0.7, slump), 1);
    rig.size('mouth', 1 - (s.mouth - 1) * 0.05, mix(s.mouth * 1.6, 1, slump), 1);
    rig.solve();
    const tie = (p: V3, k: number): V3 => {
      const t = Math.max(m.tight, slump);
      return [mix(p[0], 0.24 * k, t), mix(p[1], 0.9 - s.drop, t), mix(p[2], 0.03, t)];
    };
    rig.reach('armL', 'foreL', 'handL', tie(s.handL, -1), [-0.5, -0.1, s.pole]);
    rig.reach('armR', 'foreR', 'handR', tie(s.handR, 1), [0.5, -0.1, s.pole]);
    for (const side of ['L', 'R']) {
      const curl =
        (side === 'L' ? 1 : -1) * (s.grip * 1.4 + held * 0.6 + wander(m.t * 6, side === 'L' ? 1 : 2) * held * 0.3);
      rig.turn(`hand${side}`, 0, 0, -curl * 0.4);
      rig.turn(`fingers${side}`, 0, 0, -curl);
      rig.solve(rig.bone(`hand${side}`));
      rig.level(`sleeve${side}`, wander(m.t, 4) * 0.03 * (1 - held), 0, 0);
    }
    rig.level('hair1', Math.max(-0.5, s.head[0] * 0.2) * (1 - slump), 0, 0);
    rig.level('hair2', 0, 0, 0);
    rig.level('tail1', 0.02, 0, wander(m.t, 6) * 0.02);
    rig.level('tail2', 0, 0, wander(m.t, 7) * 0.03);
  };

  return {
    root,
    rig,
    guise,
    tall: model.tall,
    girths: model.girths,
    light: { color: 0xffffff, power: 0, at: new THREE.Vector3() },
    move(m) {
      const { a } = m;
      travelled += Math.hypot(a.x - lastX, a.z - lastZ);
      lastX = a.x;
      lastZ = a.z;
      const free = m.tight < 0.05 && m.calm === 0;
      const seen = free && a.charge > 0.5 && m.strike === 0 && m.reel < 0.1;
      if (!seen) unseen += m.dt;
      // the pose is chosen while nobody looks, so the eye only ever finds the result
      const near = Math.hypot(m.g.p.x - a.x, m.g.p.z - a.z);
      if (free && !seen && (watched || travelled > 0.8 || !began)) {
        const most = near < 2.6 ? 5 : near < 5 ? 4 : near < 9 ? 3 : 2;
        const least = near < 2.6 ? 5 : near < 5 ? 2 : near < 9 ? 1 : 0;
        const next = look.randi(least, most);
        stand = next === stand && least < most ? (next < most ? next + 1 : least) : next;
        travelled = 0;
        unseen = 0;
      }
      if (m.strike > 0) stand = 5;
      watched = seen;
      if (seen && began) {
        // not a hair moves
        crowd.begin();
        crowd.add(rig, guise);
        crowd.end();
        return;
      }
      shiver = clamp01(unseen);
      placeRoot(rig, a.x, a.y, a.z, a.yaw, 1 + a.wrath * 0.12);
      take(STANDS[stand], m);
      crowd.begin();
      crowd.add(rig, guise);
      crowd.end();
      for (let i = 0; i < STRANDS; i++) hair.root(i, rig.place('head', v, roots[i][0], roots[i][1], roots[i][2]));
      if (!began) hair.drop(m.floor + 0.02);
      else hair.carry();
      const steps = began ? Math.min(3, Math.round(m.dt * 120)) : 30;
      push.set(wander(m.t, 2) * 0.6, 0, wander(m.t, 5) * 0.6);
      for (let i = 0; i < steps; i++) hair.hang(1 / 120, m.floor + 0.01, push);
      hair.draw();
      hair.mesh.visible = guise.fade < 0.25 && guise.paper < 0.6;
      began = true;
    },
    dispose() {
      crowd.dispose();
      hair.dispose();
    },
  };
}
