// The walls across the front and the fortress gate.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { COLOR } from '../../data/colors.ts';
import { DRILL, GATE_Z, type WallDef } from '../../data/field.ts';
import { MARCH_IDS, type MarchId, ROUTES, wallIdOf } from '../../data/routes.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { Door, WorldMaterials, WorldWall } from './types.ts';

interface WallSegment {
  x0: number;
  x1: number;
  need?: number;
}

function strip(from: number, to: number, holes: WallSegment[]): WallSegment[] {
  const out: WallSegment[] = [];
  let x = from;
  for (const hole of holes) {
    if (hole.x0 > x) out.push({ x0: x, x1: hole.x0 });
    out.push(hole);
    x = hole.x1;
  }
  if (x < to) out.push({ x0: x, x1: to });
  return out;
}

function addWireSection(build: Build, width: number, random: () => number): void {
  for (let i = 0; i <= width / 1.7; i++) {
    const tiltZ = (random() - 0.5) * 0.3;
    const tiltX = (random() - 0.5) * 0.4;
    build.box(0.26, 2.7, 0.26, '#47382b', -width / 2 + i * 1.7, 1.0, 0, {
      rz: tiltZ,
      rx: tiltX,
      c: 0.03,
    });
  }
  for (let i = 0; i < 5; i++) {
    const tilt = Math.PI / 2 + (random() - 0.5) * 0.05;
    build.cyl(0.035, 0.035, width, '#6a6f72', 0, 0.5 + i * 0.42, ((i % 2) - 0.5) * 0.4, {
      rz: tilt,
      seg: 4,
    });
  }
  for (let i = 0; i < width / 0.9; i++) {
    const ringRy = 1.2 + random() * 0.5;
    build.add(new THREE.TorusGeometry(0.55, 0.035, 4, 9), '#5f6467', -width / 2 + i * 0.9, 0.8, 0, {
      ry: ringRy,
    });
  }
}

function addCracks(build: Build, random: () => number, width: number, height: number, thickness: number): void {
  const crack = (x: number, y: number, angle: number, count: number): void => {
    let px = x;
    let py = y;
    let heading = angle;
    for (let i = 0; i < count; i++) {
      const length = 0.5 + random() * 0.8;
      heading += (random() - 0.5) * 1.1;
      build.box(
        0.09,
        length,
        0.05,
        '#ff7a22',
        px + (Math.sin(heading) * length) / 2,
        py + (Math.cos(heading) * length) / 2,
        thickness / 2 + 0.07,
        { rz: -heading, glow: 2.1, c: 0.005 },
      );
      px += Math.sin(heading) * length;
      py += Math.cos(heading) * length;
      if (py > height - 1 || Math.abs(px) > width / 2 - 0.4) return;
      if (random() < 0.45 && count > 3) {
        const turn = random() < 0.5 ? 0.9 : -0.9;
        crack(px, py, heading + turn, count - 3);
      }
    }
  };
  crack(-width * 0.2, 0.3, 0.3, 8);
  crack(width * 0.18, 0.5, -0.3, 8);
  crack(0, 1.6, 0.1, 6);
  for (let i = 0; i < 7; i++) {
    build.box(
      1,
      0.5,
      0.12,
      i % 2 ? '#c9952a' : COLOR.soot,
      -width / 2 + 0.9 + (i * (width - 1.8)) / 6,
      0.45,
      thickness / 2 + 0.4,
      {
        c: 0.01,
      },
    );
  }
}

function addStoneWall(
  build: Build,
  width: number,
  height: number,
  thickness: number,
  need: number | undefined,
  id: number,
  random: () => number,
): void {
  build.box(width, height, thickness, need ? '#8a7f6e' : '#64645f', 0, height / 2 - 0.4, 0, { c: 0.12 });
  if (!need || id < 3) {
    build.box(width + 0.2, 0.7, thickness + 0.8, '#50504c', 0, height - 0.35, 0, { c: 0.1 });
  }
  for (let i = 0; i < width / 5; i++) {
    build.box(0.7, height * 0.94, 0.5, '#55554f', -width / 2 + 2.5 + i * 5, height / 2 - 0.4, thickness / 2 + 0.1, {
      c: 0.06,
    });
  }
  if (need && id < 3) {
    for (let i = 0; i < 6; i++) {
      const shardHeight = 1.2 + random() * 1.8;
      const shardX = -width / 2 + 1 + random() * (width - 2);
      const shardY = 1 + random() * (height - 2);
      const shardTilt = (random() - 0.5) * 1.8;
      build.box(0.14, shardHeight, 0.1, '#141312', shardX, shardY, thickness / 2 + 0.03, {
        rz: shardTilt,
        c: 0.01,
      });
    }
    addCracks(build, random, width, height, thickness);
  }
}

function makeWallLine(
  scene: THREE.Scene,
  mats: WorldMaterials,
  random: () => number,
  id: number,
  z: number,
  height: number,
  thickness: number,
  segments: WallSegment[],
): WorldWall {
  const line: WorldWall = { id, z, h: height, gap: null, parts: [] };
  for (const segment of segments) {
    const width = segment.x1 - segment.x0;
    const centerX = (segment.x0 + segment.x1) / 2;
    const build = new Build();
    if (id === 0) addWireSection(build, width, random);
    else addStoneWall(build, width, height, thickness, segment.need, id, random);
    const mesh = put(
      scene,
      build.mesh(id === 0 ? mats.steelMat : mats.conc, mats.glow),
      centerX,
      z,
      id === 0 ? groundY(centerX, z) : -0.3,
    );
    line.parts.push({
      line,
      x0: segment.x0,
      x1: segment.x1,
      cx: centerX,
      z,
      h: id === 0 ? 1.4 : height,
      need: segment.need || 0,
      mesh,
      alive: true,
    });
  }
  return line;
}

export function makeWalls(scene: THREE.Scene, mats: WorldMaterials, random: () => number): WorldWall[] {
  const walls: WorldWall[] = [];
  const wireSegments = [-25, -15, -5, 5, 15].map(x => ({ x0: x, x1: x + 10, need: 25 }));
  walls.push(makeWallLine(scene, mats, random, 0, -38, 2.2, 0.4, wireSegments));
  walls.push(
    makeWallLine(
      scene,
      mats,
      random,
      1,
      -82,
      5.6,
      2.6,
      strip(-60, 60, [
        { x0: -15, x1: -5, need: 60 },
        { x0: 6, x1: 16, need: 60 },
      ]),
    ),
  );
  walls.push(
    makeWallLine(
      scene,
      mats,
      random,
      2,
      -165,
      7,
      3.4,
      strip(-60, 60, [
        { x0: -19, x1: -9, need: 45 },
        { x0: 8, x1: 18, need: 85 },
      ]),
    ),
  );
  return walls;
}

export function makeDrillWall(scene: THREE.Scene, mats: WorldMaterials): WorldWall {
  const hole = { x0: -5, x1: 5, need: DRILL.need };
  const { next } = createRng(41);
  const line = makeWallLine(scene, mats, next, 2, DRILL.wallZ, 5, 1.8, strip(-32, 32, [hole]));
  line.id = DRILL.wallId; // (built like the inner wall, with its cracks)
  return line;
}

// the lines across the marches; whatever stands beside them (house fronts, rails, parapets) is in their own files
const MARCH_WIDTH: Record<MarchId, number> = { bridge: 10.6, town: 13.4, station: 26, capital: 22 };
// two iron leaves instead of the cracked stone
function hangDoors(line: WorldWall, w: WallDef, mats: WorldMaterials): void {
  const part = line.parts.find(p => p.need);
  if (!part?.mesh) return;
  const width = part.x1 - part.x0;
  const b = new Build().box(width, 1.6, 2.6, COLOR.stone, 0, w.height - 0.9, 0, { c: 0.2 });
  b.mirror(s => {
    const x = (s * width) / 4;
    b.box(width / 2 - 0.1, w.height - 1.6, 1, '#34383c', x, (w.height - 1.6) / 2, 0, { c: 0.15 });
    for (let i = 0; i < 5; i++) b.box(width / 2 - 0.6, 0.45, 0.4, COLOR.ironDark, x, 1.4 + i * 2.9, 0.6, { c: 0.06 });
    for (const dx of [-2.4, 0, 2.4])
      b.box(0.4, w.height - 2.4, 0.36, COLOR.ironDark, x + dx, (w.height - 1.6) / 2, 0.62, { c: 0.05 });
    b.add(new THREE.TorusGeometry(0.6, 0.11, 6, 14), COLOR.brass, s * 0.9, 5, 0.95);
  });
  const doors = b.mesh(mats.steelMat, mats.glow);
  part.mesh.remove(...part.mesh.children);
  part.mesh.add(doors);
}
export function makeMarchWalls(scene: THREE.Scene, mats: WorldMaterials): WorldWall[] {
  const { next } = createRng(63);
  return MARCH_IDS.flatMap(march =>
    ROUTES[march].walls.map((w, i) => {
      const wide = MARCH_WIDTH[march];
      const thick = w.opens === 'charge' ? 1.4 : 2.4;
      const height = w.height - 0.4;
      const line = makeWallLine(scene, mats, next, 2, w.z, height, thick, strip(-wide, wide, w.parts));
      line.id = wallIdOf(march, i);
      if (w.opens === 'shell') hangDoors(line, w, mats);
      return line;
    }),
  );
}

export function makeGate(scene: THREE.Scene, mats: WorldMaterials): { doors: Door[]; gateLine: WorldWall } {
  const gate = new THREE.Group();
  const doors: Door[] = [];
  for (const s of [-1, 1]) {
    const build = new Build();
    build.box(8.8, 14.2, 1.6, '#3c4146', 0, 7, 0, { c: 0.2 });
    for (let i = 0; i < 4; i++) {
      build.box(8.2, 0.7, 0.5, '#2a2e32', 0, 2 + i * 3.4, 0.95, { c: 0.08 });
    }
    for (let i = 0; i < 3; i++) {
      build.box(0.7, 13.4, 0.5, '#2a2e32', -3 + i * 3, 7, 1, { c: 0.08 });
    }
    const mesh = build.mesh(mats.steelMat, mats.glow);
    mesh.position.set(s * 4.45, -0.4, 0);
    gate.add(mesh);
    doors.push({ m: mesh, s });
  }
  gate.position.set(0, 0, GATE_Z + 0.6);
  scene.add(gate);
  const gateLine: WorldWall = {
    id: 3,
    z: GATE_Z,
    h: 15,
    gap: null,
    parts: [
      { x0: -9, x1: 9, cx: 0, z: GATE_Z, h: 15, need: 999, alive: true, mesh: gate },
      { x0: -80, x1: -9, z: GATE_Z, h: 15, need: 0, alive: true },
      { x0: 9, x1: 80, z: GATE_Z, h: 15, need: 0, alive: true },
    ],
  };
  for (const part of gateLine.parts) part.line = gateLine;
  return { doors, gateLine };
}
