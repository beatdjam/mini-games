// The camera: low behind the last man of the squad, and the shots of the landing, the lost second wave and the morning.
import * as THREE from 'three';
import { CHURCH_Z, GATE_Z } from '../data/field.ts';
import type { MarchId } from '../data/routes.ts';
import { clamp, damp, lerp, smooth } from '../logic/math.ts';
import { lookBetween } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import type { Game } from '../logic/types.ts';
import { holeAt } from '../logic/walls.ts';
import type { Ctx } from './ctx.ts';
import type { FoeView } from './foeView.ts';
import { modelOf } from './standWalls.ts';

// how far to the side the eye may go in the marches: no house fronts and no tower may swallow it
const EYE_HALF: Record<MarchId, number> = { bridge: 16, town: 12.4, station: 16, capital: 19 };
const CUT_SEC = 5.2; // the cutscene of the second wave (logic/beach.ts)
export interface CameraView {
  draw: (c: Ctx, dt: number) => void;
  start: (c: Ctx) => void;
  widen: (sec: number) => void; // steps back while the squad pours through a hole
}
// Is there a wall, a nest or a tank at this point of the line from the mech to the eye?
function blocked(g: Game, x: number, y: number, z: number, high: boolean): boolean {
  const wall = g.walls.some(
    w => w.height > 2.5 && !high && Math.abs(z - w.z) < 2.1 && y < w.height + 0.6 && !holeAt(w, x, 0.3),
  );
  return (
    wall ||
    g.enemies.some(
      e =>
        (e.kind === 'nest' && !high && Math.abs(x - e.x) < 5.4 && Math.abs(z - e.z) < 4 && y < e.y + 6.4) ||
        (e.kind === 'tank' && Math.hypot(x - e.x, z - e.z) < 3.6 && y < e.y + 3.6),
    )
  );
}
export function createCameraView(foes: FoeView): CameraView {
  const eye = new THREE.Vector3(0, 6, 20);
  let fov = 56;
  let pour = 0; // seconds left of the wider view
  let sapView = 0; // 0..1: raised, looking back over the sappers
  let near = 1; // how much of the distance is left when something is in the way

  function follow(c: Ctx, dt: number): number {
    const { g, yaw, pitch } = c;
    const m = g.mech;
    const cam = c.stage.camera;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const up = smooth(0, 1, m.guard);
    sapView = damp(sapView, g.sappers ? (cos < 0.35 ? 1 : 0.35) : 0, 2.6, dt);
    const wide = pour > 0 ? smooth(0, 0.5, pour) : 0;
    const rise = 6.1 + up * 0.4 + wide * 1.1 + sapView * 3.6;
    const back = 13.4 + up * 1.6 + wide * 3 + sapView * 1.6;
    // over the other shoulder when the lorries drive behind the mech's right
    const side = (2.6 - up * 0.8) * (g.march?.trucks.length ? -1 : 1);
    // from a point over the mech's shoulder outwards, as far as nothing stands between
    const from = { x: m.x + cos * side * 0.5, z: m.z - sin * side * 0.5 };
    const to = { x: m.x + sin * back + cos * side, y: m.y + rise - pitch * 6.5, z: m.z + cos * back - sin * side };
    let free = 1;
    for (let i = 3; i <= 20 && free === 1; i++) {
      const u = i / 20;
      const y = lerp(m.y + 3.6, to.y, u);
      if (blocked(g, lerp(from.x, to.x, u), y, lerp(from.z, to.z, u), sapView >= 0.25)) free = Math.max(0.24, u - 0.09);
    }
    near = damp(near, free, free < near ? 22 : 3.2, dt);
    const x = lerp(from.x, to.x, near);
    const z = lerp(from.z, to.z, near);
    const y = lerp(m.y + 5.4, to.y, near) + (1 - near) * 4.2;
    const rate = m.charge || g.gun.st === 'fly' ? 7 : 16;
    eye.set(damp(eye.x, x, rate, dt), damp(eye.y, Math.max(y, groundY(x, z) + 1.3), 10, dt), damp(eye.z, z, rate, dt));
    if (g.march) eye.x = clamp(eye.x, -EYE_HALF[g.march.id], EYE_HALF[g.march.id]);
    // through a hole, not through the wall beside it
    for (const w of g.walls)
      if (w.id > 0 && w.gap && Math.abs(eye.z - w.z) < 4.5 && eye.y < w.height + 2)
        eye.x = clamp(eye.x, w.gap.x0 - 0.5, w.gap.x1 + 0.5);
    cam.position.copy(eye);
    cam.lookAt(
      m.x - sin * 26 + cos * side * 0.4,
      m.y + 4.5 - sapView * 5.5 + pitch * 30,
      m.z - cos * 26 - sin * side * 0.4,
    );
    return 57 + c.feel.rush * 15 - up * 3;
  }
  // from the deck, between the men, out and up behind the mech
  function landing(c: Ctx): number {
    const cam = c.stage.camera;
    const u = c.introT;
    const e = smooth(3.3, 5.6, u);
    const m = c.g.mech;
    cam.position.set(1.35 - u * 0.1, 1.75 + Math.sin(c.t * 2.1) * 0.05, 17.4 - u * 0.22);
    cam.position.lerp(new THREE.Vector3(2.2, 6.2, m.z + 13.6), e);
    cam.lookAt(lerp(-0.5, 0.4, e), lerp(3.5, 4.2, e), lerp(2, m.z - 22, e));
    eye.copy(cam.position);
    return lerp(64, 57, e);
  }
  // behind the last of them, looking where the mech looks
  function arrival(g: Game, cam: THREE.PerspectiveCamera, sec: number): number {
    const m = g.mech;
    const u = smooth(0, 8, sec);
    if (g.march?.id === 'capital') {
      // from the palace steps: all of them, and the avenue in the sun behind
      cam.position.set(m.x - 3.4 + u * 1.2, m.y + lerp(3.2, 5.2, u), m.z - lerp(9, 14, u));
      cam.lookAt(m.x, m.y + lerp(2.6, 3.4, u), m.z + 20);
      return lerp(50, 44, u);
    }
    cam.position.set(clamp(m.x - 5, -8, 8) - u * 1.4, m.y + lerp(1.8, 4, u), m.z + lerp(10, 17, u));
    cam.lookAt(m.x + lerp(1.2, 2.4, u), m.y + lerp(4, 5.4, u), m.z - 34);
    return lerp(52, 45, u);
  }
  function morning(c: Ctx): number {
    const cam = c.stage.camera;
    const { t } = c.g.gun;
    if (c.g.mission === 'church') {
      const u = smooth(0, 9, t);
      cam.position.set(lerp(-5.4, -2.6, u), lerp(1.5, 3.1, u), CHURCH_Z + lerp(12.6, 14, u));
      cam.lookAt(lerp(1.6, 1.2, u), lerp(1.7, 3.6, u), CHURCH_Z - 16);
      return lerp(54, 47, u);
    }
    if (c.g.march) return arrival(c.g, cam, t);
    const u = smooth(0, 7, t);
    cam.position.set(lerp(-4.6, -6.4, u), lerp(1.7, 2.7, u), GATE_Z + lerp(9, 15, u));
    cam.lookAt(lerp(1.4, 3.4, u), lerp(4.2, 5.4, u), GATE_Z - 40);
    return lerp(50, 44, u);
  }
  function shot(c: Ctx, dt: number): number {
    if (c.mode === 'intro') return landing(c);
    if (c.g.cut) {
      const u = c.g.cut.t / CUT_SEC;
      c.stage.camera.position.set(6 - u * 2, 13 + u, -66);
      c.stage.camera.lookAt(24 + u * 2, 4.5, 62);
      return 23 - u * 3;
    }
    if (c.g.phase === 'won' && c.g.gun.st === 'done' && c.g.mission !== 'drill') return morning(c);
    return follow(c, dt);
  }
  // a wall or a nest that comes between the eye and the squad is taken away
  function cutAway(c: Ctx): void {
    const { g } = c;
    const eyeZ = c.stage.camera.position.z;
    const fighting = c.mode === 'play' && !g.cut && g.phase === 'play';
    for (const wall of c.world.walls) {
      const w = g.walls.find(o => o.id === wall.id);
      if (w?.opens !== 'sappers') continue;
      const hide = fighting && eyeZ < wall.z + 2.5 && g.mech.z > wall.z + 1;
      for (const p of wall.parts) {
        const broken = w.parts.some(q => !q.alive && modelOf(c.world.walls, w, q) === p);
        if (p.mesh) p.mesh.visible = !broken && !hide;
      }
    }
    for (const n of foes.nests) {
      const { z } = n.model.position;
      const near = Math.hypot(n.model.position.x - c.stage.camera.position.x, z - eyeZ) < 10;
      if (near || (eyeZ < z + 4 && eyeZ > z - 14 && g.mech.z > z + 1)) n.model.visible = false;
    }
  }
  return {
    start(c) {
      eye.set(0, 6, c.g.mech.z + 14);
      pour = 0;
      near = 1;
    },
    widen: sec => {
      pour = sec;
    },
    draw(c, dt) {
      const cam = c.stage.camera;
      pour -= dt;
      if (c.mode === 'title') {
        const a = c.t * 0.05;
        cam.position.set(-7 + Math.sin(a) * 2, 2.6, 13.5);
        cam.lookAt(6, 4.4, -26);
        cam.fov = 52;
        cam.updateProjectionMatrix();
        return;
      }
      const want = shot(c, dt);
      cutAway(c);
      fov = damp(fov, want, 8, dt);
      cam.fov = fov;
      cam.updateProjectionMatrix();
      const { shake } = c.fx;
      cam.position.x += lookBetween(-1, 1) * shake * 0.3;
      cam.position.y += lookBetween(-1, 1) * shake * 0.26;
      cam.rotation.z += lookBetween(-1, 1) * shake * 0.011;
      cam.rotation.x += c.feel.kick * 0.012;
    },
  };
}
