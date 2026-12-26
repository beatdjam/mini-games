// What gives a clue away to the eye, from about the door of its room: black drips that lead up to a pool, a shaft of
// moonlight and strewn sheets where something was left to read, and cold ground mist by a trace, where the breath shows.
import * as THREE from 'three';
import { eyeOf, flat, sameFloor } from '../logic/geom.ts';
import { findPath } from '../logic/path.ts';
import { floorAt } from '../logic/space.ts';
import type { Game, Prop, Vec } from '../logic/types.ts';
import type { Part } from './contract.ts';

const LIFT = 0.018; // m above the floor
const DRIP_FAR = 16; // m that the drips lead away from a pool
const DRIP_STEP = 0.32; // m between two of them near the pool; they thin out
const DRIPS = 700;
const SHEETS = 80;
const SHAFTS = 12;
const SHAFT = { long: 2.7, wide: 0.42, bright: 0.52 };
const SHAFT_WAY = new THREE.Vector3(0.24, -0.9, 0.36).normalize(); // steeper than the moon: it has to come in over the desks
const DESK = 0.78; // m: where most of what is left to read lies
const MISTS = 32;
const MIST = 0.26; // how dense
const COLD = 7; // m from a trace: the breath shows
const BREATH_EVERY = 2.3; // s
const BREATH_SEC = 2;
const PUFFS = 6;
const GONE = 1.2; // 1/s: how fast a cue fades once its clue was found
const DRIP_COLOR = 0x060508;
const SHEET_COLOR = 0xb9b3a2;
const MOON = 0xa9c4f2;
const FROST = 0x9fb6d6;

// a source of its own: the dive's is not for the picture
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
function blob(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 1 + 0.22 * Math.sin(a * 3 + 1) + 0.13 * Math.sin(a * 5);
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(r, 0);
  }
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
function softDot(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,.38)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}
// light that falls slanting on one spot: brightest at the bottom, gone at the top
function shaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(MOON) }, power: { value: SHAFT.bright } },
    vertexShader: `varying vec2 v; varying vec3 n; varying vec3 e;
void main(){ v=uv; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-m.xyz); gl_Position=projectionMatrix*m; }`,
    fragmentShader: `uniform vec3 color; uniform float power; varying vec2 v; varying vec3 n; varying vec3 e;
void main(){ float rim=pow(clamp(abs(dot(n,e)),0.,1.),2.2); float along=smoothstep(0.,.1,v.y)*pow(clamp(1.-v.y,0.,1.),1.2); gl_FragColor=vec4(color*power*rim*along,1.); }`,
  });
}

interface Shaft {
  prop: Prop;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  power: number;
}
interface Puff {
  sprite: THREE.Sprite;
  t: number;
  vx: number;
  vz: number;
}
export function createCues(scene: THREE.Scene): Part {
  const place = new THREE.Object3D();
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, most: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry, material, most);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const wet = new THREE.MeshStandardMaterial({
    color: DRIP_COLOR,
    roughness: 0.16,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const drips = instanced(blob(), wet, DRIPS);
  const sheets = instanced(
    new THREE.PlaneGeometry(0.21, 0.3).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: SHEET_COLOR, roughness: 0.95, side: THREE.DoubleSide }),
    SHEETS,
  );
  const dot = softDot();
  const patchMaterial = new THREE.MeshBasicMaterial({
    map: dot,
    color: MOON,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const patches = instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patchMaterial, SHAFTS * 2);
  const mistMaterial = new THREE.SpriteMaterial({ map: dot, color: FROST, transparent: true, depthWrite: false });
  const mist = Array.from({ length: MISTS }, () => {
    const sprite = new THREE.Sprite(mistMaterial);
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });
  const column = new THREE.CylinderGeometry(SHAFT.wide * 0.8, SHAFT.wide, SHAFT.long, 20, 1, true);
  column.translate(0, SHAFT.long / 2, 0);
  const shafts: Shaft[] = [];
  const spare = Array.from({ length: SHAFTS }, () => {
    const mesh: Shaft['mesh'] = new THREE.Mesh(column, shaftMaterial());
    mesh.visible = false;
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), SHAFT_WAY.clone().negate());
    scene.add(mesh);
    return mesh;
  });
  const puffs: Puff[] = Array.from({ length: PUFFS }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: dot, color: FROST, transparent: true, opacity: 0, depthWrite: false }),
    );
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, t: BREATH_SEC, vx: 0, vz: 0 };
  });
  let owner: Game | null = null;
  let found = -1; // how many props were done when the cues were laid
  let breathT = 0;
  let nextPuff = 0;
  let t = 0;

  function put(mesh: THREE.InstancedMesh, most: number, x: number, y: number, z: number, turn: number, s: Vec): void {
    if (mesh.count >= most) return;
    place.position.set(x, y, z);
    place.rotation.set(0, turn, 0);
    place.scale.set(s.x, s.y, s.z);
    place.updateMatrix();
    mesh.setMatrixAt(mesh.count++, place.matrix);
  }
  // the drips follow the way someone would walk from the doors, so that they are met on the way in
  function lead(g: Game, pool: Prop, roll: () => number): void {
    const doors = g.school.doors
      .map(d => ({ x: d.x, y: d.level * 3.6, z: d.z }))
      .filter(d => sameFloor(d, pool) && flat(d, pool) < DRIP_FAR + 4)
      .sort((a, b) => flat(a, pool) - flat(b, pool))
      .slice(0, 3);
    for (const door of doors) {
      let gone = 0;
      let next = 0.9;
      let from: Vec = pool;
      for (const p of findPath(g.school, pool, door) ?? []) {
        const d = flat(from, p);
        while (next <= gone + d && next < DRIP_FAR) {
          const k = (next - gone) / Math.max(d, 1e-6);
          const side = (roll() - 0.5) * 0.5;
          const x = from.x + (p.x - from.x) * k + side;
          const z = from.z + (p.z - from.z) * k + (roll() - 0.5) * 0.5;
          const size = (0.05 + 0.13 * roll()) * (1.25 - next / DRIP_FAR);
          const s = { x: size, y: 1, z: size * (0.7 + roll() * 0.9) };
          put(drips, DRIPS, x, floorAt(g.school, x, z, pool.y) + LIFT, z, roll() * 6.3, s);
          next += DRIP_STEP * (0.6 + roll() * 0.8) * (1 + next / 7);
        }
        gone += d;
        from = p;
      }
    }
  }
  function lay(g: Game): void {
    const roll = dice(g.seed + 77);
    for (const mesh of [drips, sheets, patches]) mesh.count = 0;
    for (const m of mist) m.visible = false;
    let mists = 0;
    for (const s of shafts.splice(0)) {
      s.mesh.visible = false;
      spare.push(s.mesh);
    }
    for (const q of g.props) {
      if (q.done) continue;
      if (q.kind === 'pool') lead(g, q, roll);
      if (q.kind === 'paper') {
        const mesh = spare.pop();
        if (mesh) {
          mesh.position.set(q.x, q.y + DESK * 0.6, q.z);
          mesh.visible = true;
          shafts.push({ prop: q, mesh, power: 1 });
        }
        for (const [y, size] of [
          [DESK + 0.04, 1.1],
          [LIFT * 2, 1.9],
        ])
          put(patches, SHAFTS * 2, q.x, q.y + y, q.z, 0, { x: size, y: 1, z: size });
        for (let i = 0; i < 6; i++) {
          const [a, far] = [roll() * 6.3, 0.5 + roll() * 1.1];
          const [x, z] = [q.x + Math.cos(a) * far, q.z + Math.sin(a) * far];
          put(sheets, SHEETS, x, floorAt(g.school, x, z, q.y) + LIFT + i * 0.002, z, roll() * 6.3, {
            x: 1,
            y: 1,
            z: 1,
          });
        }
      }
      if (q.kind === 'trace')
        for (let i = 0; i < 8 && mists < MISTS; i++) {
          const [a, far] = [roll() * 6.3, 0.2 + roll() * 1.2];
          const m = mist[mists++];
          m.visible = true;
          const high = 0.7 + roll() * 0.5;
          // (its lower rim ends above the floor, or the floor would cut it off in a line)
          m.position.set(q.x + Math.cos(a) * far, q.y + high / 2 + roll() * 0.15, q.z + Math.sin(a) * far);
          m.scale.set(1.2 + roll() * 0.7, high, 1);
        }
    }
    for (const mesh of [drips, sheets, patches]) mesh.instanceMatrix.needsUpdate = true;
  }
  function breathe(g: Game): void {
    const eye = eyeOf(g.p);
    const p = puffs[nextPuff];
    nextPuff = (nextPuff + 1) % PUFFS;
    const [fx, fz] = [-Math.sin(g.p.yaw), -Math.cos(g.p.yaw)];
    // a little to the right, where the eye behind her shoulder sees it
    p.sprite.position.set(eye.x + fx * 0.24 - fz * 0.12, eye.y - 0.02, eye.z + fz * 0.24 + fx * 0.12);
    p.sprite.visible = true;
    p.vx = fx * 0.55 + g.p.vx * 0.5;
    p.vz = fz * 0.55 + g.p.vz * 0.5;
    p.t = 0;
  }
  return {
    update(g, dt) {
      t += dt;
      const done = g.props.reduce((n, q) => n + (q.done ? 1 : 0), 0);
      if (g !== owner || done !== found) {
        owner = g;
        found = done;
        lay(g);
      }
      mistMaterial.opacity = MIST * (0.9 + 0.1 * Math.sin(t * 0.9));
      for (const s of shafts) {
        s.power = Math.max(0, s.power - (s.prop.done ? GONE * dt : 0));
        // (seen from inside it would be a white wall)
        const clear = Math.min(1, Math.max(0, (flat(s.prop, g.p) - 1.2) / 2.5));
        s.mesh.material.uniforms.power.value =
          SHAFT.bright * s.power * clear * (0.94 + 0.06 * Math.sin(t * 0.7 + s.prop.x));
      }
      breathT -= dt;
      const cold = g.props.some(q => q.kind === 'trace' && !q.done && sameFloor(q, g.p) && flat(q, g.p) < COLD);
      if (cold && breathT <= 0 && dt > 0) {
        breathT = BREATH_EVERY;
        breathe(g);
      }
      for (const p of puffs) {
        if (!p.sprite.visible) continue;
        p.t += dt;
        const k = p.t / BREATH_SEC;
        p.sprite.visible = k < 1;
        p.sprite.position.x += p.vx * dt * (1 - k);
        p.sprite.position.z += p.vz * dt * (1 - k);
        p.sprite.position.y += 0.09 * dt;
        p.sprite.scale.setScalar(0.16 + 0.7 * k);
        p.sprite.material.opacity = 0.75 * Math.min(1, k * 6) * (1 - k);
      }
    },
    on() {},
  };
}
