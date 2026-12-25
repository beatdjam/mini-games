// Window frames with their panes, and the sliding doors, all pushed open.
import * as THREE from 'three';
import type { Door, School, Wall } from '../../data/school/types.ts';
import { Build, dice } from '../geo.ts';
import { PAINT } from './paints.ts';
import { floorOf, roomAt } from './plan.ts';

const SASH = 0.86; // m wide, about
const MOON = new THREE.Color(0x7fa3d8).convertSRGBToLinear();

export interface Frames {
  build: Build;
  glass: THREE.Mesh;
}
interface Panes {
  position: number[];
  normal: number[];
  look: number[]; // u, v within the pane and how cracked it is
}

export function buildFrames(school: School): Frames {
  const b = new Build();
  const panes: Panes = { position: [], normal: [], look: [] };
  for (const w of school.walls) if (w.window) windowFrame(school, w, b, panes);
  for (const d of school.doors) doorLeaves(school, d, b);
  return { build: b, glass: glassMesh(panes) };
}

function windowFrame(school: School, w: Wall, b: Build, panes: Panes): void {
  const alongX = w.z0 === w.z1;
  const [a, e] = alongX ? [w.x0, w.x1] : [w.z0, w.z1];
  const at = alongX ? w.z0 : w.x0;
  const middle = (a + e) / 2;
  const beside = [0.3, -0.3].map(s =>
    alongX ? roomAt(school, w.level, middle, at + s) : roomAt(school, w.level, at + s, middle),
  );
  const outside = beside.some(i => i < 0 || school.rooms[i].kind === 'yard');
  // the light on a frame is that of the room it belongs to
  b.room = beside.find(i => i >= 0 && school.rooms[i].kind !== 'yard') ?? 0;
  const [wide, high] = [e - a, w.high - w.low];
  const count = Math.max(1, Math.round(wide / SASH));
  const roll = dice(Math.abs(middle * 3.7 + at * 11 + w.level * 5 + w.low) + 1);
  const place = alongX
    ? ([middle, floorOf(w.level) + w.low, at, 0] as const)
    : ([at, floorOf(w.level) + w.low, middle, Math.PI / 2] as const);
  b.push(...place);
  const frame = outside ? PAINT.sash : PAINT.timber;
  b.paint(frame, { rough: 0.55, grain: 0.5 });
  const deep = outside ? 0.11 : 0.12;
  b.box(wide, 0.05, deep, 0, 0.025, 0).box(wide, 0.05, deep, 0, high - 0.025, 0);
  b.box(0.05, high, deep, -wide / 2 + 0.025, high / 2, 0).box(0.05, high, deep, wide / 2 - 0.025, high / 2, 0);
  if (outside) b.box(wide + 0.06, 0.035, 0.16, 0, -0.012, 0.06).box(wide + 0.06, 0.035, 0.16, 0, -0.012, -0.06);
  const inner = wide - 0.1;
  const each = inner / count;
  for (let i = 0; i < count; i++) {
    // two tracks; now and then a sash was left open
    const open = outside && w.level === 0 && count > 2 && i === 1 && roll() > 0.8 ? each * 0.7 : 0;
    const x = -inner / 2 + each * (i + 0.5) + open;
    const z = i % 2 ? 0.022 : -0.022;
    const s = each + 0.03;
    const h = high - 0.1;
    b.paint(frame, { rough: 0.55, grain: 0.6 }, roll(0.86, 1));
    b.box(s, 0.05, 0.032, x, 0.075, z).box(s, 0.045, 0.032, x, high - 0.07, z);
    b.box(0.042, h, 0.032, x - s / 2 + 0.021, high / 2, z).box(0.042, h, 0.032, x + s / 2 - 0.021, high / 2, z);
    const bars = h > 1.2 ? 2 : 1;
    for (let k = 1; k <= bars; k++) b.box(s, 0.022, 0.026, x, 0.05 + (h * k) / (bars + 1), z);
    const luck = roll();
    const broken = outside && luck > 0.94;
    const boarded = outside && !broken && luck > 0.9 && w.level === 0;
    const cracked = outside && !broken && !boarded && luck > 0.78;
    if (boarded) {
      b.paint(PAINT.desktop, { rough: 0.85, grain: 1 }, 0.8);
      b.box(s * 0.98, h * 0.98, 0.015, x, high / 2, z + 0.03);
    } else if (broken) shards(b, x, high / 2, z, s, h, roll);
    if (cracked) {
      // paper tape from corner to corner
      b.paint(PAINT.tape, { rough: 0.9 }, 0.8);
      const turn = Math.atan2(h, s);
      const long = Math.hypot(h, s) * 0.94;
      for (const t of [turn, -turn]) b.box(long, 0.045, 0.004, x, high / 2, z + 0.018, { rz: t });
    }
    if (!broken && !boarded) pane(panes, x, high / 2, z, s, h, cracked ? 1 : 0, place);
  }
  b.pop();
}
// what is left of a pane in its frame
function shards(
  b: Build,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  roll: (a?: number, e?: number) => number,
): void {
  b.paint(0x8fa6b8, { rough: 0.08, metal: 0.2 });
  for (let i = 0; i < 7; i++) {
    const s = roll() > 0.5 ? 1 : -1;
    const t = roll(-0.4, 0.4);
    const side = i % 2 === 0;
    const size = roll(0.05, 0.16);
    b.add(
      new THREE.ConeGeometry(size, size * 3.2, 3, 1).scale(1, 1, 0.03),
      x + (side ? s * (w / 2 - 0.09) : t * w),
      y + (side ? t * h : s * (h / 2 - 0.09)),
      z,
      { rz: side ? (s * Math.PI) / 2 : s > 0 ? Math.PI : 0 },
    );
  }
}
const corner = new THREE.Vector3();
const facing = new THREE.Vector3();
function pane(
  panes: Panes,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  crack: number,
  [px, py, pz, yaw]: readonly [number, number, number, number],
): void {
  const up = new THREE.Vector3(0, 1, 0);
  facing.set(0, 0, 1).applyAxisAngle(up, yaw);
  const put = (u: number, v: number): void => {
    corner.set(x + (u - 0.5) * w, y + (v - 0.5) * h, z).applyAxisAngle(up, yaw);
    panes.position.push(corner.x + px, corner.y + py, corner.z + pz);
    panes.normal.push(facing.x, facing.y, facing.z);
    panes.look.push(u, v, crack);
  };
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ])
    put(u, v);
}
// Old glass: dust in the corners, a pale sheen where the moon stands behind it, dark from outside.
function glassMesh(panes: Panes): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(panes.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(panes.normal, 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(panes.look, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { moon: { value: MOON } },
    vertexShader: `attribute vec3 look; varying vec3 l,p,n;
void main(){ l=look; p=position; n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 moon; varying vec3 l,p,n;
float h2(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5); }
float n2(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 to=p-cameraPosition; float d=length(to); to/=d;
  vec2 q=vec2(p.x+p.z,p.y);
  float dirt=n2(q*5.)*.5+n2(q*13.)*.3+n2(q*vec2(60.,9.))*.2;
  vec2 e=min(l.xy,1.-l.xy); float edge=exp(-min(e.x,e.y)*9.);
  float haze=smoothstep(.35,.9,dirt)*.5+edge*.55*dirt;
  float inside=step(to.z,0.)*step(abs(p.z),.2)+step(0.,to.z)*step(11.,p.z);   // seen from within, to the night
  float graze=pow(1.-abs(dot(to,n)),4.);
  float a=.05+haze*.3+graze*.45+(1.-inside)*smoothstep(3.,14.,d)*.55*step(.5,step(abs(p.z),.2)+step(11.,p.z));
  vec3 c=moon*(.05+haze*(.16+.3*inside)+graze*.12);
  if(l.z>.5){ float k=abs(n2(l.xy*vec2(5.,6.))-.5); a+=smoothstep(.03,.0,k)*.35; c+=moon*smoothstep(.02,.0,k)*.4; }
  gl_FragColor=vec4(c,clamp(a,0.,.92));
}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 10;
  return mesh;
}

// Two leaves of a sliding door, both pushed to one side, on the face that looks to the corridor.
function doorLeaves(school: School, d: Door, b: Build): void {
  if (d.wide > 2.5 || d.id.startsWith('walk-') || d.id === 'walk' || d.id === 'court') return;
  const alongX = d.along === 'x';
  const y = floorOf(d.level);
  const beside = [0.4, -0.4].map(s => roomAt(school, d.level, d.x + (alongX ? 0 : s), d.z + (alongX ? s : 0)));
  const hall = beside[1] >= 0 && ['corridor', 'yard'].includes(school.rooms[beside[1]].kind) ? -1 : 1;
  b.room = Math.max(0, beside[hall === -1 ? 1 : 0]);
  const glass = ['porch-west', 'porch-east'].includes(d.id);
  const big = d.id.startsWith('gym');
  const high = big ? 2.4 : glass ? 2.3 : 2.1;
  // the frame of the doorway
  b.push(d.x, y, d.z, alongX ? 0 : Math.PI / 2);
  b.paint(glass ? PAINT.steel : PAINT.timberDark, { rough: 0.6, grain: glass ? 0 : 0.7 });
  for (const s of [-1, 1]) b.box(0.05, high, 0.2, s * (d.wide / 2 - 0.01), high / 2, 0);
  b.box(d.wide, 0.05, 0.2, 0, high - 0.01, 0);
  b.paint(PAINT.steelDark, { rough: 0.4, metal: 0.7 }).box(d.wide * 2, 0.008, 0.02, d.wide / 2, 0.004, hall * 0.14);
  const roll = dice(Math.abs(d.x * 13 + d.z * 7 + d.level) + 2);
  const wide = d.wide / 2 + 0.04;
  // (pushed away from the end of the wall, to where there is room)
  const first = d.id.endsWith('-back') || d.id === 'porch-west' || d.id === 'infirmary-out' ? -1 : 1;
  for (const i of [0, 1]) {
    const gone = roll();
    if (gone > 0.93) continue; // a door that is not there any more
    const x = first * (d.wide / 2 + wide / 2 + 0.02 + i * roll(0.02, 0.25) - (i === 0 ? roll(0, 0.16) : 0));
    const z = hall * (0.115 + i * 0.045);
    b.push(x, 0, z, 0, 0, gone > 0.86 ? 0.03 : 0);
    if (glass) porchLeaf(b, wide, high);
    else if (big) steelLeaf(b, wide, high);
    else classLeaf(b, wide, high);
    b.pop();
  }
  b.pop();
}
function classLeaf(b: Build, w: number, h: number): void {
  const wood = { rough: 0.5, grain: 0.9 };
  b.paint(PAINT.door, wood);
  b.box(0.09, h - 0.03, 0.034, -w / 2 + 0.045, h / 2, 0).box(0.09, h - 0.03, 0.034, w / 2 - 0.045, h / 2, 0);
  for (const [y, t] of [
    [0.09, 0.15],
    [1, 0.09],
    [h - 0.07, 0.09],
  ])
    b.box(w - 0.16, t, 0.034, 0, y, 0);
  b.paint(PAINT.door, wood, 0.86).box(w - 0.17, 0.82, 0.016, 0, 0.55, 0);
  b.paint(PAINT.door, wood)
    .box(0.03, 0.96, 0.028, 0, 1.52, 0)
    .box(w - 0.17, 0.03, 0.028, 0, 1.52, 0);
  b.paint(0x24313a, { rough: 0.12, metal: 0.1 }).box(w - 0.17, 0.96, 0.006, 0, 1.52, 0);
  b.paint(PAINT.brass, { rough: 0.35, metal: 0.8 });
  for (const s of [-1, 1]) b.box(0.035, 0.12, 0.042, s * (w / 2 - 0.05), 0.98, 0, { c: 0.008 });
}
function porchLeaf(b: Build, w: number, h: number): void {
  b.paint(PAINT.steel, { rough: 0.45, metal: 0.55 });
  for (const s of [-1, 1]) b.box(0.06, h, 0.04, s * (w / 2 - 0.03), h / 2, 0);
  for (const y of [0.1, 0.95, h - 0.05]) b.box(w - 0.12, y === 0.1 ? 0.2 : 0.07, 0.036, 0, y, 0);
  b.paint(0x24313a, { rough: 0.1, metal: 0.15 }).box(w - 0.1, h - 0.3, 0.008, 0, h / 2, 0);
}
function steelLeaf(b: Build, w: number, h: number): void {
  b.paint(PAINT.steelGreen, { rough: 0.55, metal: 0.25 });
  b.box(w, h - 0.04, 0.04, 0, h / 2, 0, { c: 0.006 });
  for (const y of [0.3, h / 2, h - 0.3]) b.box(w - 0.1, 0.07, 0.062, 0, y, 0, { c: 0.008 });
  b.paint(PAINT.steelDark, { rough: 0.4, metal: 0.7 }).box(0.03, 0.24, 0.09, w / 2 - 0.12, 1.05, 0, { c: 0.008 });
}
