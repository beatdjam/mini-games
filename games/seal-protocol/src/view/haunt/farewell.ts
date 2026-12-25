// The end of a haunt. Once it is sealed the struggle goes out of it, it turns to white paper and scatters upwards, and for
// a few breaths somebody stands where it was: the one it had been. Then the room is only a room.
import * as THREE from 'three';
import type { KindId } from '../../data/ids.ts';
import type { Model } from './body.ts';
import { clamp01, lerp, SIDES, step01, wander } from './look.ts';
import { CALLER, WAITING, WATCHMAN } from './models/person.ts';
import { Crowd, newGuise, placeRoot, Rig } from './rig.ts';
import type { V3 } from './sculpt.ts';
import { ghost } from './skin.ts';
import { END } from './end.ts';

const WHO: Record<KindId, Model> = { mikaeri: WAITING, yobigoe: CALLER, hikui: WATCHMAN };

export interface Farewell {
  root: THREE.Group;
  update: (kind: KindId, at: { x: number; y: number; z: number; yaw: number }, t: number, clock: number) => number;
}
export function createFarewell(): Farewell {
  const root = new THREE.Group();
  const guise = newGuise(3);
  let crowd: Crowd | null = null;
  let rig = new Rig(WAITING.bones);
  let who: KindId | null = null;

  const pose = (kind: KindId, t: number, clock: number): number => {
    const breath = Math.sin(clock * 1.5) * 0.008;
    const act = step01(t, 5.7, 7.0);
    const leg = WHO[kind].bones[0].at[1];
    rig.move('hips', 0, -0.012, 0);
    rig.turn('hips', 0, 0, 0);
    rig.turn('spine', breath, 0, 0);
    rig.turn('chest', breath, 0, 0);
    rig.turn('neck', 0, 0, 0);
    rig.turn('head', -0.12, 0, 0);
    let body = 0;
    const hands: V3[] = [
      [-0.24, leg - 0.1, 0.02],
      [0.24, leg - 0.1, 0.02],
    ];
    let lamp = 0;
    if (kind === 'mikaeri') {
      // she stands with her back to you, as she always did, and this time turns round, and bows
      body = Math.PI * (1 - act);
      const bow = step01(t, 7.0, 7.9);
      rig.turn('spine', -bow * 0.35, 0, 0);
      rig.turn('chest', -bow * 0.2, 0, 0);
      rig.turn('head', -0.1 - bow * 0.3, 0, 0);
      hands[0] = [-0.045, leg + 0.03 - bow * 0.03, -0.17];
      hands[1] = [0.045, leg + 0.05 - bow * 0.03, -0.18];
    } else if (kind === 'yobigoe') {
      // a pupil who has been calling into a telephone lowers the hand: somebody has answered
      hands[1] = [lerp(0.13, 0.22, act), lerp(leg + 0.6, leg - 0.08, act), lerp(-0.1, -0.02, act)];
      rig.turn('head', lerp(-0.18, 0.14, act), lerp(-0.25, 0, act), lerp(-0.16, 0, act));
    } else {
      // the watchman lifts his lantern to look at you, then puts out the light
      const out = step01(t, 7.2, 7.7);
      hands[1] = [0.26, lerp(leg + 0.1, leg + 0.44, act) - out * 0.12, -0.4];
      rig.turn('head', -0.05 - out * 0.22, 0, 0);
      lamp = 1 - out;
    }
    rig.solve();
    for (const [side, k] of SIDES) {
      rig.reach(`arm${side}`, `fore${side}`, `hand${side}`, hands[k < 0 ? 0 : 1], [0.5 * k, -0.3, 0.8]);
      rig.reach(`leg${side}`, `shin${side}`, `foot${side}`, [0.085 * k, 0.075, 0.02], [0, 0, -1]);
      rig.level(`foot${side}`, 0, 0, 0);
    }
    guise.light = lamp;
    return body;
  };
  return {
    root,
    // returns how strongly the person shines, 0..1
    update(kind, at, t, clock) {
      const [come, there, leave, gone] = END.person;
      const strong = t < come ? 0 : step01(t, come, there) * (1 - step01(t, leave, gone));
      root.visible = strong > 0;
      if (strong === 0 && who === kind) return 0;
      if (who !== kind) {
        if (crowd) {
          root.remove(crowd.mesh);
          crowd.dispose();
        }
        const m = WHO[kind];
        crowd = new Crowd(m.shape(), m.bones.length, 1, ghost(m.tall), false);
        rig = new Rig(m.bones);
        root.add(crowd.mesh);
        who = kind;
      }
      if (!crowd) return 0;
      const turn = pose(kind, t, clock);
      placeRoot(
        rig,
        at.x,
        at.y + 0.02 + step01(t, leave, gone) * 0.12 + wander(clock * 0.5, 1) * 0.004,
        at.z,
        at.yaw + turn,
      );
      guise.fade = 1 - clamp01(strong);
      crowd.begin();
      crowd.add(rig, guise);
      crowd.end();
      return strong;
    },
  };
}
