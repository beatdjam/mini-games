// The outside: the night sky with the hills around the town, the face of the building, the gates, the yards.
import * as THREE from 'three';
import type { School } from '../../data/school/types.ts';
import { dice, type Build, type Vec3 } from '../geo.ts';
import { MOON_WAY } from '../stage.ts';
import { plantTree } from './furniture.ts';
import { PAINT } from './paints.ts';
import type { Sheets } from './prints.ts';

const STEEL = { rough: 0.45, metal: 0.7 };
const STONE = { rough: 0.95 };
const ROOF = 7.2;

export function createSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { moon: { value: MOON_WAY.clone().negate() } },
    vertexShader: `varying vec3 d;
void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform vec3 moon; varying vec3 d;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float cloud(vec2 p){ return n2(p)*.5+n2(p*2.1+3.)*.25+n2(p*4.3+7.)*.14+n2(p*8.7)*.08; }
void main(){
  vec3 n=normalize(d); float y=n.y;
  vec3 c=mix(vec3(.030,.050,.086),vec3(.008,.015,.034),smoothstep(0.,.55,y));
  c+=vec3(.030,.030,.034)*exp(-max(y,0.)*9.);   // the town behind the hills
  float m=dot(n,moon);
  float haze=cloud(n.xz/max(y+.18,.08)*1.3);
  float veil=smoothstep(.38,.72,haze);
  vec2 s=vec2(atan(n.x,n.z)*90.,y*120.);
  float star=step(.9965,h1(floor(s)))*smoothstep(.55,.1,length(fract(s)-.5));
  c+=vec3(.5,.6,.75)*star*(1.-veil)*smoothstep(.1,.35,y)*.55;
  c=mix(c,vec3(.034,.050,.078)*(.7+haze),veil*.75);
  c+=vec3(.42,.55,.78)*(pow(max(m,0.),220.)*.5+pow(max(m,0.),18.)*.085)*(.6+.7*veil);
  float disc=smoothstep(.99955,.99966,m);
  c=mix(c,vec3(2.2,2.35,2.5)*(.72+.28*n2(n.xy*160.)),disc*(1.-veil*.55));
  // two rows of hills, the nearer with trees along its back
  float a=atan(n.x,n.z);
  float far=.055+.05*n2(vec2(a*3.,1.))+.02*n2(vec2(a*9.,2.));
  float near=.03+.055*n2(vec2(a*4.+9.,5.))+.014*n2(vec2(a*40.,3.))+.012*n2(vec2(a*130.,4.));
  c=mix(c,vec3(.012,.020,.036),smoothstep(.004,-.004,y-far));
  float light=step(.985,h1(floor(vec2(a*160.,y*260.))))*step(near-.035,y)*step(y,near-.006);
  c=mix(c,vec3(.005,.009,.016),smoothstep(.002,-.002,y-near));
  c+=vec3(.5,.42,.26)*light*.4;
  gl_FragColor=vec4(c,1.);
}`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = 5; // after everything solid, so that it is only worked out where it is seen
  return sky;
}

export function buildOutside(
  school: School,
  indexOf: (id: string) => number,
  build: (room: number) => Build,
  sheets: (room: number) => Sheets,
): { lamp: Vec3 } {
  const [front, court, garden] = ['front', 'court', 'garden'].map(indexOf);
  const [b, c, g] = [front, court, garden].map(i => {
    const made = build(i);
    made.room = i;
    return made;
  });
  face(b, 12, 1);
  face(c, 0, -1);
  roofs(b, c, g);
  porch(b, sheets(front), front);
  gate(b, sheets(front), front);
  grounds(b, g);
  backGate(g);
  beyond(build(-1), school.rooms.length);
  return { lamp: streetLamp(b) };
}

// ribs between the windows, eaves over them, pipes down the wall
function face(b: Build, z: number, s: 1 | -1): void {
  const [from, to] = s > 0 ? [-28, 28] : [-16, 16];
  b.paint(PAINT.outside, STONE, 0.94);
  for (let x = from; x <= to; x += 4) {
    if (s > 0 && x === 4) b.box(0.34, 4.1, 0.2, x, 5.2, z + s * 0.14);
    else b.box(0.34, ROOF + 0.05, 0.2, x, ROOF / 2, z + s * 0.14, { c: 0.012 });
  }
  const long = to - from + (s > 0 ? 0.4 : -0.3);
  for (const y of [2.62, 6.22]) b.box(long, 0.09, 0.44, (from + to) / 2, y, z + s * 0.28);
  b.paint(PAINT.outsideLow, STONE, 0.9).box(long, 0.16, 0.1, (from + to) / 2, 3.55, z + s * 0.1);
  b.paint(PAINT.steelDark, { rough: 0.7, metal: 0.3 });
  for (const x of s > 0 ? [-20.4, 12.4] : [-12.35, 8.4]) {
    b.pipe([x, 0.1, z + s * 0.36], [x, ROOF, z + s * 0.36], 0.05, 8);
    for (const y of [1, 3, 5]) b.box(0.16, 0.05, 0.14, x, y, z + s * 0.32);
  }
}
function roofs(b: Build, c: Build, g: Build): void {
  // the parapet all around, a water tank, the clock that stopped
  b.paint(PAINT.outside, STONE, 0.88);
  b.box(56.6, 0.75, 0.24, 0, ROOF + 0.32, 12.12)
    .box(0.24, 0.75, 18.4, -28.12, ROOF + 0.32, 3)
    .box(0.24, 0.75, 18.4, 28.12, ROOF + 0.32, 3);
  b.paint(PAINT.outsideLow, STONE).box(56.8, 0.08, 0.36, 0, ROOF + 0.72, 12.12);
  c.paint(PAINT.outside, STONE, 0.88).box(34, 0.75, 0.24, 0, ROOF + 0.32, -0.12);
  c.paint(PAINT.outsideLow, STONE).box(34, 0.08, 0.36, 0, ROOF + 0.72, -0.12);
  g.paint(PAINT.outside, STONE, 0.88)
    .box(11.2, 0.75, 0.24, -22.5, ROOF + 0.32, -6.12)
    .box(11.2, 0.75, 0.24, 22.5, ROOF + 0.32, -6.12);
  for (const x of [-17, 17]) g.box(0.24, 0.75, 6.2, x, ROOF + 0.32, -3);
  b.paint(PAINT.slab, STONE, 0.7).box(56, 0.1, 18, 0, ROOF - 0.02, 3);
  b.paint(PAINT.steel, { rough: 0.6, metal: 0.4 }, 0.8).cyl(1.05, 1.05, 1.5, 18, ROOF + 1.9, 3, { seg: 18 });
  b.paint(PAINT.steelDark, STEEL);
  for (let i = 0; i < 4; i++)
    b.pipe(
      [18 + Math.cos(i * 1.57 + 0.8) * 0.8, ROOF, 3 + Math.sin(i * 1.57 + 0.8) * 0.8],
      [18 + Math.cos(i * 1.57 + 0.8) * 0.8, ROOF + 1.2, 3 + Math.sin(i * 1.57 + 0.8) * 0.8],
      0.05,
    );
  b.pipe([-20, ROOF, 5], [-20, ROOF + 3.4, 5], 0.03, 6);
  for (let i = 0; i < 6; i++)
    b.pipe([-20.6 + i * 0.05, ROOF + 2.6 + i * 0.14, 5], [-19.4 - i * 0.05, ROOF + 2.6 + i * 0.14, 5], 0.012, 4);
}
function porch(b: Build, s: Sheets, room: number): void {
  // a slab over the doors, and a clock tower no higher than it had to be
  b.paint(PAINT.outside, STONE, 0.95).box(8.2, 0.24, 2.5, 4, 2.86, 13.3, { c: 0.02 });
  b.paint(PAINT.outsideLow, STONE).box(8.4, 0.08, 2.65, 4, 3.02, 13.3);
  b.paint(PAINT.outside, STONE).box(3, 1.9, 0.7, 4, ROOF + 0.9, 11.9, { c: 0.03 });
  b.paint(PAINT.outsideLow, STONE).box(3.2, 0.12, 0.9, 4, ROOF + 1.9, 11.9);
  s.room = room;
  b.paint(PAINT.black, { rough: 0.4 }).cyl(0.64, 0.64, 0.08, 4, ROOF + 1, 12.27, { rx: Math.PI / 2, seg: 32 });
  s.hang('clock', 4, ROOF + 1, 12.32, Math.PI, 1.18);
  // two steps up to the doors, worn in the middle
  b.paint(PAINT.floorBare, STONE, 0.95).box(7.2, 0.03, 1.5, 4, 0.015, 12.85, { c: 0.01 });
  b.paint(PAINT.rubber, { rough: 1 }, 1.4)
    .box(2.2, 0.02, 0.8, 2.4, 0.045, 12.75)
    .box(2.2, 0.02, 0.8, 5.6, 0.045, 12.75);
}
function gate(b: Build, s: Sheets, room: number): void {
  s.room = room;
  for (const [x, wide] of [
    [0.95, 0.62],
    [7.05, 0.62],
  ]) {
    b.paint(PAINT.stone, STONE, 0.95).box(wide, 2.5, 0.62, x, 1.25, 30, { c: 0.03 });
    b.paint(PAINT.stone, STONE, 0.8).box(wide + 0.12, 0.14, 0.74, x, 2.57, 30, { c: 0.03 });
  }
  s.hang('name', 7.05, 1.45, 29.68, 0, 0.3);
  // a steel gate on a rail; its bars let the road be seen
  b.paint(PAINT.steelGreen, STEEL, 0.75);
  for (const y of [0.16, 0.9, 1.62]) b.box(5.5, 0.06, 0.05, 4, y, 30);
  for (let x = 1.32; x <= 6.7; x += 0.134) b.box(0.022, 1.5, 0.022, x, 0.88, 30);
  b.paint(PAINT.steelDark, STEEL).box(6, 0.012, 0.05, 4, 0.008, 30);
  s.hang('closed', 3.1, 1.2, 29.94, 0, 0.7, { roll: 0.02 });
}
function backGate(b: Build): void {
  for (const x of [-25.3, -22.7]) b.paint(PAINT.stone, STONE, 0.9).box(0.4, 2.4, 0.42, x, 1.2, -20, { c: 0.02 });
}
function grounds(b: Build, g: Build): void {
  const roll = dice(77);
  // paving from the gate to the doors
  for (let z = 13.75; z < 29.6; z += 0.82)
    for (let i = 0; i < 3; i++) {
      if (roll() > 0.96) continue;
      b.paint(PAINT.floorBare, STONE, roll(0.72, 1)).box(0.92, 0.04, 0.78, 3.05 + i * 0.95, roll(0, 0.012), z, {
        ry: roll(-0.012, 0.012),
        rz: roll(-0.008, 0.008),
        c: 0.01,
      });
    }
  // stepping stones to the shrine, a gate of old wood before it
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    g.paint(PAINT.stone, STONE, roll(0.75, 1)).cyl(
      0.3,
      0.33,
      0.07,
      -9.6 + t * 7.6 + Math.sin(t * 5) * 0.5,
      0.012,
      -1.6 - t * 8.4,
      { seg: 9 },
    );
  }
  g.paint(PAINT.crimson, { rough: 0.9, grain: 0.8 }, 0.42);
  for (const s of [-1, 1]) g.cyl(0.055, 0.07, 2.15, -2 + s * 0.92, 1.07, -13.5, { seg: 10, rz: s * 0.035 });
  g.box(2.5, 0.09, 0.12, -2, 2.2, -13.5, { c: 0.01 })
    .box(2.05, 0.08, 0.07, -2, 1.86, -13.5, { c: 0.01 })
    .box(0.08, 0.26, 0.06, -2, 2.03, -13.5);
  g.paint(PAINT.timberDark, { rough: 0.95, grain: 1 }).box(2.7, 0.07, 0.17, -2, 2.27, -13.5, { c: 0.01 });
  rope(g, [-2.85, 1.92, -13.42], [-1.15, 1.92, -13.42], 0.14);
  // weeds
  for (let i = 0; i < 900; i++) {
    const yard = i % 3 > 0;
    const [to, x, z] = yard ? [b, roll(-27.5, 27.5), roll(12.6, 29.6)] : [g, roll(-27.6, 16.6), roll(-19.6, -0.6)];
    if (yard ? Math.abs(x - 4) < 1.8 : z > -6 && Math.abs(x) > 16.5) continue;
    if (!yard && x < -17 && z > -6.4) continue;
    const near = yard ? Math.min(z - 12, 30 - z, x + 28, 28 - x) : 1;
    if (near > 1.4 && roll() > 0.35) continue;
    to.paint(roll() > 0.45 ? PAINT.moss : PAINT.leafDry, { rough: 1 }, roll(0.35, 0.85));
    for (let k = 0; k < 4; k++) {
      const [turn, tall] = [roll(0, 6), roll(0.08, 0.34)];
      to.pipe([x, 0, z], [x + Math.cos(turn) * tall * 0.4, tall, z + Math.sin(turn) * tall * 0.4], 0.005, 3);
    }
  }
  for (let i = 0; i < 260; i++) {
    const [to, x, z] = i % 2 ? [b, roll(-20, 24), roll(12.5, 29)] : [g, roll(-16, 16), roll(-19, -1)];
    to.paint(PAINT.leafDry, { rough: 1 }, roll(0.35, 0.8))
      .push(x, 0.02, z, roll(0, 6), roll(-0.4, 0.4), roll(-0.4, 0.4))
      .box(0.06, 0.003, 0.09, 0, 0, 0, { taper: 0.5 })
      .pop();
  }
}
// a rope of straw with paper streamers, thick in the middle
export function rope(b: Build, from: Vec3, to: Vec3, sag: number, thick = 0.036, streamers = 4): void {
  const at = (t: number): Vec3 => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const turn = Math.atan2(-(to[2] - from[2]), to[0] - from[0]);
  b.paint(PAINT.straw, { rough: 1, grain: 0.6 }, 0.85);
  const STEPS = 22;
  for (let strand = 0; strand < 3; strand++)
    for (let i = 0; i < STEPS; i++) {
      const point = (k: number): Vec3 => {
        const t = k / STEPS;
        const [p, r, spin] = [
          at(t),
          thick * (0.45 + 0.55 * Math.sin(t * Math.PI)) * 0.62,
          t * length * 17 + strand * 2.094,
        ];
        return [p[0], p[1] + Math.cos(spin) * r, p[2] + Math.sin(spin) * r];
      };
      b.pipe(point(i), point(i + 1), thick * (0.45 + 0.55 * Math.sin(((i + 0.5) / STEPS) * Math.PI)) * 0.62, 5);
    }
  b.paint(PAINT.paper, { rough: 0.95 }, 1.05);
  for (let k = 0; k < streamers; k++) {
    // zigzag strips, folded from one sheet
    const [x, y, z] = at((k + 0.5) / streamers);
    b.push(x, y, z, turn);
    for (let i = 0; i < 4; i++)
      b.box(0.055, 0.078, 0.0025, (i % 2 ? 0.024 : -0.024) + (i - 1.5) * 0.006, -0.05 - i * 0.07, 0.014 - i * 0.003, {
        rx: 0.1 + i * 0.05,
        rz: i % 2 ? 0.16 : -0.16,
      });
    b.pop();
  }
}
function streetLamp(b: Build): Vec3 {
  const [x, z] = [15.6, 31.4];
  b.paint(PAINT.steelDark, { rough: 0.6, metal: 0.4 }, 0.9)
    .pipe([x, 0, z], [x, 6.6, z], 0.075, 8)
    .pipe([x, 6.5, z], [x - 0.5, 6.85, z - 1.2], 0.04, 6);
  b.box(0.3, 0.13, 0.62, x - 0.6, 6.86, z - 1.45, { ry: 0.39, c: 0.03 });
  // wires to the next pole, away into the dark
  b.paint(PAINT.black, { rough: 0.8 });
  for (const k of [0, 1])
    b.cable(
      [
        [x, 6.2 + k * 0.25, z],
        [x - 14, 5.7 + k * 0.25, z + 2],
        [x - 30, 6.4 + k * 0.25, z + 4],
      ],
      0.012,
      14,
      3,
    );
  return [x - 0.62, 6.78, z - 1.5];
}
// what stands behind the walls: ground, bare trees, the poles of the road
function beyond(b: Build, room: number): void {
  b.room = room;
  b.paint(PAINT.earth, { rough: 1 }, 0.3)
    .box(240, 0.02, 90, 0, -0.03, 75)
    .box(240, 0.02, 90, 0, -0.03, -83.2)
    .box(90, 0.02, 72, -73.2, -0.03, -4)
    .box(90, 0.02, 72, 73.2, -0.03, -4);
  b.paint(PAINT.slab, { rough: 0.95 }, 0.5).box(120, 0.02, 5, 0, -0.012, 33.2);
  const places: [number, number][] = [
    [-32, 20],
    [-33, 8],
    [-31.5, -4],
    [-34, -15],
    [-22, -24],
    [-12, -25],
    [32, 24],
    [33, 10],
    [31.5, -3],
    [29, -16],
    [-18, 36],
    [22, 36.5],
    [-9, -31],
    [33, -24],
  ];
  places.forEach(([x, z], i) => {
    b.push(x, 0, z, i, 0, 0);
    plantTree(b, 100 + i);
    b.pop();
  });
}
