// Yobigoe, "the calling voice": a stooping thing without eyes. Its ears are as large as shields, its face is split from
// How it moves. The shape comes from models/yobigoe.ts and can be swapped: only the names of the bones matter here.
import * as THREE from 'three';
import { bump, clamp01, ease, footfall, lerp, look, Pace, SIDES, turnTo, wander } from './look.ts';
import type { Body, Mood } from './body.ts';
import { Crowd, newGuise, placeRoot, Rig } from './rig.ts';
import { type V3 } from './sculpt.ts';
import { skin } from './skin.ts';
import { Tubes, twisted, type Ball } from './tubes.ts';
import { YOBIGOE } from './models/yobigoe.ts';
import type { Model } from './body.ts';
const CORDS = 84;
const BALLS: [string, number][] = [
  ['chest', 0.2],
  ['spine', 0.17],
  ['hips', 0.18],
  ['armL', 0.085],
  ['armR', 0.085],
];
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const push = new THREE.Vector3();

export function createYobigoe(model: Model = YOBIGOE): Body {
  const root = new THREE.Group();
  const rig = new Rig(model.bones);
  const PHONES = model.bones.filter(d => d.name.startsWith('phone')).length;
  const crowd = new Crowd(model.shape(), model.bones.length, 1, skin(model.look));
  const cords = new Tubes(
    CORDS,
    11,
    5,
    twisted(new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.36 }), 90, 2, 0.75),
    0.9,
  );
  // rooted all over the hump and the back of the head, like a straw raincoat
  const roots = Array.from({ length: CORDS }, (_, i) => {
    const t = i / CORDS;
    const from = t < 0.16 ? 'head' : t < 0.6 ? 'chest' : t < 0.76 ? 'armL' : t < 0.92 ? 'armR' : 'spine';
    const side = look.rand(-1, 1);
    const at: V3 =
      from === 'head'
        ? [side * 0.06, look.rand(0.08, 0.17), look.rand(0.0, 0.08)]
        : from === 'chest'
          ? [side * 0.18, 0.15 - side * side * 0.08, look.rand(-0.2, 0.16)]
          : from !== 'spine'
            ? [(from === 'armL' ? -1 : 1) * look.rand(0, 0.09), 0.06 - look.rand(0, 0.07), look.rand(-0.05, 0.08)]
            : [side * 0.12, 0.09 - side * side * 0.04, look.rand(-0.06, 0.2)];
    cords.length[i] = i < PHONES ? look.rand(0.55, 0.95) : look.rand(0.55, 1.45);
    cords.radius[i] = look.rand(0.0055, 0.0095);
    return { from, at };
  });
  // the receivers hang from the front of the shoulders, where they are seen
  for (let i = 0; i < PHONES; i++)
    roots[i] = { from: 'chest', at: [(i - 2) * 0.085, 0.02 + (i % 2) * 0.03, -0.2 + Math.abs(i - 2) * 0.05] };
  root.add(crowd.mesh, cords.mesh);
  const balls: Ball[] = BALLS.map(([, r]) => ({ x: 0, y: 0, z: 0, r }));
  const guise = newGuise(4.1);
  const pace = new Pace();
  let began = false;
  let faceYaw = 0;
  let faceUp = 0;
  let open = 0;
  let still = 0;
  let earL = 0;
  let earR = 0;

  const pose = (m: Mood): void => {
    const { a } = m;
    const held = m.tight * (1 - m.calm);
    const free = 1 - Math.max(m.tight, m.calm);
    const { dt, t } = m;
    pace.step(a.x, a.z, a.yaw, dt);
    still = pace.speed < 0.25 ? still + dt : 0;
    // the head goes to the sound first; the body comes after
    const heard = a.goal && Math.hypot(a.goal.x - a.x, a.goal.z - a.z) > 0.4 ? a.goal : null;
    const want = heard ? turnTo(a.yaw, Math.atan2(-(heard.x - a.x), -(heard.z - a.z))) : wander(t * 0.5, 3) * 0.7;
    const listen = clamp01(still - 1.2) * free * (heard ? 0.25 : 1) * (1 - m.open);
    faceYaw = lerp(faceYaw, Math.max(-1.75, Math.min(1.75, want)) * free, ease(heard ? 16 : 3, dt));
    faceUp = lerp(faceUp, a.state === 'hunt' ? 0.12 : m.open > 0.1 ? 0.5 : -0.05, ease(4, dt));
    const calling = bump(t % 5.2, 0.3, 0.8, 2.1) * (a.state === 'hunt' || a.state === 'roam' ? free : 0);
    const gape = Math.max(
      m.strike * 1.25,
      m.open * 1.2,
      calling * 0.55,
      m.reel * 0.8,
      held * (0.45 + 0.3 * wander(t * 5, 2)),
    );
    open = lerp(open, clamp01(gape), ease(18, dt));
    guise.light = open * (0.55 + 0.25 * Math.sin(t * 34)) * (1 - m.calm);
    const breath = Math.sin(t * 1.7) * 0.02;
    const run = clamp01(pace.speed / 3);
    const bob = Math.sin((pace.far / 0.9) * Math.PI) * 0.025 * run;
    const rear = Math.max(m.strike, m.open * 0.22);
    const fight = held * Math.sin(t * 27) * 0.06 + m.reel * Math.sin(t * 80) * 0.05;
    const jolt = m.reel * 0.35;
    rig.move('hips', 0, -0.1 * listen + bob - rear * 0.05 - m.calm * 0.2, 0.05 * listen);
    rig.turn('hips', rear * 0.35, fight * 0.6, wander(t, 1) * 0.03);
    rig.turn(
      'spine',
      rear * 0.3 + breath + m.away.z * jolt - m.calm * 0.2,
      fight,
      Math.sin((pace.far / 0.9) * Math.PI) * 0.06 * run,
    );
    rig.turn(
      'chest',
      rear * 0.25 - breath + m.away.z * jolt - 0.12 * listen - m.calm * 0.2,
      fight * 1.5,
      -m.away.x * jolt,
    );
    const roll = listen * 0.85;
    rig.turn('neck1', faceUp * 0.3 - listen * 0.55 - m.calm * 0.4 - rear * 0.3, faceYaw * 0.35 + fight, -roll * 0.2);
    rig.turn('neck2', faceUp * 0.3 - listen * 0.35 - m.calm * 0.4 - rear * 0.3, faceYaw * 0.35 - fight * 2, roll * 0.3);
    const twitch = Math.max(0, wander(t * 3.1, 8) - 0.72) * 2;
    rig.turn(
      'head',
      faceUp * 0.4 + m.away.z * jolt - rear * 0.35,
      faceYaw * 0.35 + held * wander(t * 11, 5) * 0.4,
      roll * 0.75 + twitch * 0.4,
    );
    const seek = 1 - clamp01(a.charge * 1.4);
    earL = lerp(earL, wander(t * 1.3, 11) * 0.7 * seek + (heard ? 0.25 : 0), ease(14, dt));
    earR = lerp(earR, wander(t * 1.1, 17) * 0.7 * seek - (heard ? 0.25 : 0), ease(14, dt));
    // pricked up: both dishes turned square to the front
    const cup = m.open * 0.45;
    const flat = -cup + held * 0.5 + m.reel * 0.8 + m.calm * 0.6;
    rig.turn('earL', 0, earL - flat, flat * 0.5);
    rig.turn('earR', 0, earR + flat, -flat * 0.5);
    const shut = 0.034 * (1 - open) - open * 0.012;
    rig.move('lipAL', shut, 0, -open * 0.012);
    rig.move('lipAR', -shut, 0, -open * 0.012);
    rig.move('lipBL', shut * 1.2, 0, -open * 0.02);
    rig.move('lipBR', -shut * 1.2, 0, -open * 0.02);
    rig.solve();
    const stride = 0.14 + run * 0.16;
    const walk = clamp01(pace.speed * 2);
    for (const [side, k] of SIDES) {
      const odd = k > 0 ? 0 : 0.5;
      const [hz, hy] = footfall(pace.far, stride, odd, 0.16);
      const [fz, fy] = footfall(pace.far, stride, odd + 0.42, 0.13);
      const claw = rear * free;
      const tied = held * 0.9 + m.calm * 0.6;
      const hand: V3 = [
        lerp(lerp(0.4, 0.62, claw), 0.27, tied) * k,
        lerp(0.07 + hy * walk, 1.5 + (k > 0 ? 0.12 : 0), claw),
        lerp(lerp(-0.5 - hz * walk, -0.78, claw), -0.42, tied),
      ];
      rig.reach(`arm${side}`, `fore${side}`, `hand${side}`, hand, [0.75 * k, 0.4, 0.65]);
      rig.level(`hand${side}`, claw * 1.2 + hy * walk * 2.4, 0.25 * k, 0);
      rig.reach(
        `leg${side}`,
        `shin${side}`,
        `foot${side}`,
        [0.21 * k, 0.07 + fy * walk, 0.42 - fz * walk],
        [0.35 * k, 0.3, -1],
      );
      rig.level(`foot${side}`, -fy * 2, 0.1 * k, 0);
    }
  };

  return {
    root,
    rig,
    guise,
    tall: model.tall,
    girths: model.girths,
    light: { color: 0xff5a30, power: 0, at: new THREE.Vector3() },
    move(m) {
      const { a } = m;
      placeRoot(rig, a.x, a.y, a.z, a.yaw, 1 + a.wrath * 0.15);
      pose(m);
      for (let i = 0; i < CORDS; i++) cords.root(i, rig.place(roots[i].from, v, ...roots[i].at));
      if (!began) cords.drop(m.floor + 0.01);
      else cords.carry();
      BALLS.forEach(([bone, r], i) => {
        rig.place(bone, v, 0, -0.03, 0);
        Object.assign(balls[i], { x: v.x, y: v.y, z: v.z, r });
      });
      push.set(wander(m.t, 2) * 0.8, 0, wander(m.t, 5) * 0.8);
      const steps = began ? Math.min(3, Math.round(m.dt * 120)) : 40;
      for (let i = 0; i < steps; i++) cords.hang(1 / 120, m.floor + 0.01, push, 0.972, balls);
      cords.draw();
      cords.mesh.visible = guise.fade < 0.3 && guise.paper < 0.6;
      for (let i = 0; i < PHONES; i++) {
        cords.point(i, cords.points - 1, v);
        cords.point(i, cords.points - 2, w);
        rig.pin(`phone${i}`, v, w.subVectors(v, w).normalize());
      }
      crowd.begin();
      crowd.add(rig, guise);
      crowd.end();
      this.light.power = guise.light * 0.22;
      rig.place('neck2', this.light.at, 0, 0, -0.3);
      began = true;
    },
    dispose() {
      crowd.dispose();
      cords.dispose();
    },
  };
}
