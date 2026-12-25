// The fluorescent lamps: tubes under a white shade. A lamp that comes on stutters first, one with an old tube never
// stops, and one that was eaten is black.
import * as THREE from 'three';
import type { School } from '../../data/school/types.ts';
import type { NightStage } from '../stage.ts';
import type { Build } from '../geo.ts';
import { PAINT } from './paints.ts';
import { fixtures, warmth, type Fixture } from './plan.ts';

const START = 1.1; // s of stutter
const LAMP_POWER = 0.95; // of the light on whoever walks under it
const NEAR = 14; // m: lamps further away light nobody

export interface Lamps {
  tubes: THREE.InstancedMesh;
  update: (lit: (room: number) => boolean, camera: THREE.Vector3, t: number) => boolean; // true: a room was switched
  isLit: (room: number) => boolean;
  eaten: (room: number) => void;
}
export function hangLamps(school: School, build: (room: number) => Build): void {
  school.rooms.forEach((room, i) => {
    const b = build(i);
    b.room = i;
    for (const f of fixtures(room)) {
      const ceiling = room.level * 3.6 + room.high;
      b.paint(PAINT.cloth, { rough: 0.5 }, 0.82);
      if (room.kind === 'gym') {
        b.lathe(
          [
            [0.02, 0.3],
            [0.1, 0.28],
            [0.3, 0.02],
            [0.32, 0],
          ],
          f.x,
          f.y,
          f.z,
          16,
        ).pipe([f.x, f.y + 0.3, f.z], [f.x, ceiling, f.z], 0.012);
        continue;
      }
      b.box(1.26, 0.035, 0.2, f.x, f.y + 0.05, f.z, { taper: 0.8 })
        .box(1.26, 0.03, 0.02, f.x, f.y + 0.025, f.z - 0.1, { rx: 0.5 })
        .box(1.26, 0.03, 0.02, f.x, f.y + 0.025, f.z + 0.1, { rx: -0.5 });
      if (ceiling - f.y > 0.2)
        for (const s of [-1, 1]) b.pipe([f.x + s * 0.45, f.y + 0.05, f.z], [f.x + s * 0.45, ceiling, f.z], 0.007, 5);
    }
  });
}

export function createLamps(school: School, stage: NightStage, setLamp: (room: number, level: number) => void): Lamps {
  const all: { at: Fixture; room: number }[] = school.rooms.flatMap((room, i) =>
    fixtures(room).map(at => ({ at, room: i })),
  );
  const tube = new THREE.CylinderGeometry(0.016, 0.016, 1.16, 7).rotateZ(Math.PI / 2);
  const tubes = new THREE.InstancedMesh(tube, new THREE.MeshBasicMaterial({ color: 0xffffff }), all.length);
  tubes.instanceColor = new THREE.BufferAttribute(new Float32Array(all.length * 3), 3);
  const place = new THREE.Matrix4();
  all.forEach(({ at, room }, i) => {
    const gym = school.rooms[room].kind === 'gym';
    place.makeScale(gym ? 0.35 : 1, gym ? 6 : 1, gym ? 6 : 1).setPosition(at.x, at.y + (gym ? 0.1 : 0), at.z);
    tubes.setMatrixAt(i, place);
  });
  tubes.frustumCulled = false;
  const state = school.rooms.map(() => ({ lit: false, since: -9, gone: false }));
  const levels = school.rooms.map(() => 0);
  const color = new THREE.Color();
  const bulb = new THREE.Color(PAINT.flame).convertSRGBToLinear();
  const shine = new THREE.Color(PAINT.tube).convertSRGBToLinear();
  // the stutter of an old tube
  const level = (room: number, t: number): number => {
    const s = state[room];
    if (!s.lit) return 0;
    const age = t - s.since;
    const tick = Math.floor(t * 23);
    const chance = Math.abs(Math.sin(tick * 12.9898 + room * 4.1) * 43758.5453) % 1;
    if (age < START) return chance < age / START ? 0.9 : 0.06;
    const bad = room % 3 === 0; // some never burn quietly
    const fit = Math.sin(t * 0.7 + room) > 0.93;
    return bad && fit && chance > 0.55 ? 0.35 : 1 - 0.03 * chance;
  };
  return {
    tubes,
    isLit: room => state[room].lit,
    eaten(room) {
      state[room].gone = true;
    },
    update(lit, camera, t) {
      let switched = false;
      state.forEach((s, i) => {
        const next = lit(i);
        if (next !== s.lit) {
          s.lit = next;
          s.since = t;
          if (next) s.gone = false;
          switched = true;
        }
        levels[i] = level(i, t);
        setLamp(i, school.rooms[i].lamps ? levels[i] : 1); // (elsewhere it is the light that falls in from next door)
      });
      const dead = 0.055;
      all.forEach(({ at, room }, i) => {
        const k = levels[room];
        color
          .copy(shine)
          .lerp(bulb, warmth(school.rooms[room]))
          .multiplyScalar(state[room].gone ? 0.004 : at.dead ? dead : dead + k * 2.6);
        tubes.setColorAt(i, color);
      });
      if (tubes.instanceColor) tubes.instanceColor.needsUpdate = true;
      const close = all
        .filter(l => !l.at.dead && levels[l.room] > 0.02 && Math.abs(l.at.y - camera.y) < 8)
        .map(l => ({ ...l, d: Math.hypot(l.at.x - camera.x, (l.at.y - camera.y) * 0.5, l.at.z - camera.z) }))
        .filter(l => l.d < NEAR)
        .sort((a, b) => a.d - b.d);
      stage.lamps.forEach((lamp, i) => {
        const l = close[i];
        const gym = l && school.rooms[l.room].kind === 'gym';
        lamp.intensity = l ? LAMP_POWER * levels[l.room] * (gym ? 1.8 : 1) * (1 - (l.d / NEAR) ** 4) : 0;
        lamp.distance = gym ? 16 : 7;
        if (l) lamp.color.copy(shine).lerp(bulb, warmth(school.rooms[l.room]));
        if (l) lamp.position.set(l.at.x, l.at.y - 0.15, l.at.z);
      });
      return switched;
    },
  };
}
