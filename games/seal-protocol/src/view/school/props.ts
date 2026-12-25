// What the rules put down in the school: traces, pools, papers, relics, supplies, loot, switches, and the altar. A
// thing is built where it lies when the dive begins, and is drawn while its room is in sight.
import * as THREE from 'three';
import type { School, Spot } from '../../data/school/types.ts';
import type { Game, GameEvent, Prop, Vec } from '../../logic/types.ts';
import type { SchoolView } from '../contract.ts';
import { Build, dice } from '../geo.ts';
import type { NightStage } from '../stage.ts';
import { PAINT } from './paints.ts';
import { backing, floorOf, roomAt, roomOf } from './plan.ts';
import { Sheets, type Prints } from './prints.ts';
import {
  BACK_LEAF,
  backLeafShape,
  RELICS,
  SUPPLIES,
  TRACES,
  altarShape,
  lootShape,
  paperShape,
  switchShape,
  type PropShape,
  type Rest,
} from './propShapes.ts';
import { createLoosePaint, type Shared } from './surface.ts';

const FAR = 20; // m: small things are not drawn further away
const POOL_R = 0.6; // m
const WASH = 1.6; // s for a pool to dry up

const FLAMES = 'flames'; // the part of the altar that shines: its candles

export interface PropsView extends SchoolView {
  look: (rooms: Set<number>, eye: THREE.Vector3) => void; // before every frame: what is in sight
}
interface Placed {
  root: THREE.Group;
  room: number;
  prop: Prop | null;
  gone: number; // s since it was done
}

// What a spot's thing lies on: the furniture behind it, the wall behind it, or the floor.
export function restOf(school: School, spot: Spot): Rest {
  const room = school.rooms.find(r => r.id === spot.room);
  const ceiling = room?.high || 3;
  const behind = backing(school, spot);
  if (behind.kind === 'block' && behind.top <= 1.35)
    return { y: behind.top, back: behind.distance + Math.min(0.2, behind.deep / 2), wall: false, ceiling };
  if (behind.kind === 'wall') return { y: 0, back: behind.distance, wall: true, ceiling };
  // against tall furniture it lies on the floor in front of it
  return { y: 0, back: Math.min(0.1, behind.distance), wall: false, ceiling };
}
const spotOf = (school: School, prop: Prop): Spot => {
  const level = prop.y > 3 ? 1 : 0;
  const lists: Partial<Record<Prop['kind'], Spot[]>> = school.spots;
  const found = lists[prop.kind]?.find(s => s.level === level && Math.hypot(s.x - prop.x, s.z - prop.z) < 0.3);
  return found ?? { x: prop.x, z: prop.z, level, yaw: 0, room: prop.room };
};
// Where to show the small white dot of a thing, and where a hand reaches for it.
export function propPoint(school: School, prop: Prop): Vec {
  const spot = spotOf(school, prop);
  const rest = restOf(school, spot);
  const height: Partial<Record<Prop['kind'], number>> = { switch: 1.22, trace: 1.2, pool: 0.1, exit: 1.1 };
  const high = height[prop.kind] ?? (prop.kind === 'paper' && rest.wall ? 1.5 : rest.y + 0.08);
  return {
    x: spot.x + Math.sin(spot.yaw) * rest.back,
    y: floorOf(spot.level) + high,
    z: spot.z + Math.cos(spot.yaw) * rest.back,
  };
}
const SHAPE_OF: Partial<Record<Prop['kind'], (what: string) => PropShape | undefined>> = {
  trace: what => TRACES[what],
  paper: () => paperShape,
  relic: what => RELICS[what],
  supply: what => SUPPLIES[what] ?? SUPPLIES.ball,
  loot: lootShape,
  switch: () => switchShape,
};

export function createProps(stage: NightStage, school: School, shared: Shared, prints: Prints): PropsView {
  const { scene } = stage;
  const paint = createLoosePaint(shared);
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true });
  const marks = new THREE.MeshStandardMaterial({
    map: prints.texture,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const poolLook = new THREE.MeshStandardMaterial({
    color: 0x050507,
    roughness: 0.07,
    metalness: 0.2,
    envMapIntensity: 2.2,
  });
  const poolTime = { value: 0 };
  poolLook.onBeforeCompile = shader => {
    shader.uniforms.t = poolTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float t;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed=position; float r=length(position.xz);
float up=max(0.,1.-r/${POOL_R.toFixed(2)});
transformed.y+=up*(.02+.016*sin(t*1.7+position.x*9.)*sin(t*1.3+position.z*11.));`,
      );
  };
  // the light of the candles; it is always in the scene, so that no shader is built when the altar is set
  const candle = new THREE.PointLight(PAINT.flame, 0, 7, 1.6);
  scene.add(candle);

  // the back gate: two leaves that swing out once the sealing is over
  const back = school.exits.back;
  const garden = school.rooms.findIndex(r => r.id === back.room);
  const leaves = [-1, 1].map(side => {
    const at: Spot = { x: 0, z: 0, level: 0, yaw: 0, room: back.room };
    const root = build(backLeafShape, at, { y: 0, back: 0, wall: false, ceiling: 3 }, 3);
    // (its face, with the paper seal, looks into the garden)
    root.position.set(back.x - side * BACK_LEAF, 0, -20);
    root.rotation.y = side > 0 ? 0 : Math.PI;
    scene.add(root);
    return { root, side };
  });
  let open = 0;

  const placed: Placed[] = [];
  let owner: Prop[] | null = null; // the dive these things belong to
  let altar: (Placed & { x: number; z: number }) | null = null;
  let t = 0;

  function build(shape: PropShape, spot: Spot, rest: Rest, seed: number): THREE.Group {
    const [b, glow, s] = [new Build(), new Build(), new Sheets(prints)];
    const y = floorOf(spot.level);
    b.push(spot.x, y, spot.z, spot.yaw);
    glow.push(spot.x, y, spot.z, spot.yaw);
    const [sin, cos] = [Math.sin(spot.yaw), Math.cos(spot.yaw)];
    shape({
      b,
      glow,
      s,
      rest,
      roll: dice(seed),
      print: (name, [px, py, pz], yaw, wide, o) =>
        void s.hang(name, spot.x + px * cos + pz * sin, y + py, spot.z - px * sin + pz * cos, spot.yaw + yaw, wide, o),
    });
    const root = new THREE.Group();
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, solid: boolean): void => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = solid;
      mesh.receiveShadow = material !== shine;
      if (material === marks) mesh.renderOrder = 6;
      if (material === shine) mesh.name = FLAMES;
      root.add(mesh);
    };
    if (!b.empty) add(b.geometry(), paint, true);
    if (!glow.empty) add(glow.geometry(), shine, false);
    if (!s.empty) add(s.geometry(), marks, false);
    return root;
  }
  function pool(prop: Prop): THREE.Group {
    const shape = new THREE.CircleGeometry(POOL_R, 40).rotateX(-Math.PI / 2);
    const p = shape.getAttribute('position') as THREE.BufferAttribute; // (three's circles are never interleaved)
    for (let i = 1; i < p.count; i++) {
      const turn = Math.atan2(p.getZ(i), p.getX(i));
      const k = 0.86 + 0.1 * Math.sin(turn * 3 + prop.x) + 0.05 * Math.sin(turn * 7 + prop.z);
      p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k);
    }
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(shape, poolLook);
    mesh.receiveShadow = true;
    root.add(mesh);
    root.position.set(prop.x, prop.y + 0.006, prop.z);
    return root;
  }
  function clear(): void {
    for (const p of placed) drop(p);
    placed.length = 0;
    if (altar) drop(altar);
    altar = null;
  }
  function drop(p: Placed): void {
    scene.remove(p.root);
    p.root.traverse(o => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
  function put(g: Game): void {
    clear();
    owner = g.props;
    g.props.forEach((prop, i) => {
      const shape = SHAPE_OF[prop.kind]?.(prop.what);
      if (prop.kind !== 'pool' && !shape) return; // (the gates are part of the yard)
      const spot = spotOf(school, prop);
      const root = shape ? build(shape, spot, restOf(school, spot), i + 11) : pool(prop);
      scene.add(root);
      placed.push({ root, room: roomAt(school, spot.level, spot.x, spot.z), prop, gone: prop.done ? 99 : 0 });
    });
  }
  // traces are read and switches are pressed, but they stay; everything else is taken
  const stays = (prop: Prop): boolean => prop.kind === 'trace' || prop.kind === 'switch';
  return {
    look(rooms, eye) {
      for (const p of placed) {
        const taken = !!p.prop && p.prop.done && !stays(p.prop) && (p.prop.kind !== 'pool' || p.gone > WASH);
        const at = p.prop ?? p.root.position;
        p.root.visible = !taken && rooms.has(p.room) && Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) < FAR;
      }
      if (altar) altar.root.visible = rooms.has(altar.room);
      for (const { root } of leaves) root.visible = rooms.has(garden);
    },
    update(g, dt) {
      t += dt;
      poolTime.value = t;
      if (g.props !== owner) put(g);
      open += ((g.stage === 'leave' || g.stage === 'out' ? 1 : 0) - open) * Math.min(1, dt * 1.4);
      for (const { root, side } of leaves) root.rotation.y = (side > 0 ? 0 : Math.PI) + side * open * 1.35;
      for (const p of placed) {
        if (!p.prop?.done) continue;
        p.gone += dt;
        if (p.prop.kind === 'pool') p.root.scale.setScalar(Math.max(0.001, 1 - p.gone / WASH));
      }
      if (altar && (altar.x !== g.altar?.x || altar.z !== g.altar.z)) {
        drop(altar);
        altar = null;
      }
      if (g.altar && !altar) {
        const { x, y, z } = g.altar;
        const spot: Spot = { ...school.places[g.altar.place], x, z };
        const root = build(altarShape, { ...spot, level: 0 }, { y: 0, back: 0, wall: false, ceiling: 3 }, 5);
        root.position.y = y;
        scene.add(root);
        altar = { root, room: roomOf(school, x, y, z), prop: null, gone: 0, x, z };
        candle.position.set(x, y + 1.25, z);
      }
      const flames = altar?.root.getObjectByName(FLAMES);
      if (flames) flames.visible = !!g.altar?.candles;
      candle.intensity =
        altar && g.altar?.candles ? 1.9 + 0.12 * Math.sin(t * 11) * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 23) : 0;
    },
    on(_e: GameEvent) {
      // (what is searched and set is read from the state)
    },
  };
}
