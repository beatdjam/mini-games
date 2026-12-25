// What holds an anomaly: straw ropes round its body and out to the floor, zigzag papers on the ropes, and charms stuck
// all over it. The number of papers tells how far the binding has come; the ropes tell how long it will still hold.
import * as THREE from 'three';
import { COLOR, CSS_COLOR } from '../../data/colors.ts';
import type { Body } from './body.ts';
import { clamp01, ease, lerp, look, step01 } from './look.ts';
import { Tubes, twisted } from './tubes.ts';

const WRAPS = 4;
const STAYS = 6; // ropes from the body to the floor
const POINTS = 28;
const SHIDE = 14; // zigzag papers, on the wraps
const CHARMS = 34;
const PAPERS = SHIDE + CHARMS;
const FAR = 1.75; // m from the body to where a rope is tied down
const BREAKING = 0.36; // below this the ropes begin to go

export interface Hold {
  bind: number; // 0..1
  bound: number; // s since it was bound, -1 when it is not
  calm: number;
  t: number;
  floor: number;
}
export interface Binding {
  root: THREE.Group;
  update: (body: Body, hold: Hold, dt: number) => void;
  burst: (burn: boolean) => void; // it tears itself loose
  clear: () => void;
}

// one picture with both papers: a zigzag on the left, a charm on the right
function paperTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas context is not available');
  c.fillStyle = '#e9e4d6';
  // four folded leaves, each hanging from the corner of the one above
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? 44 : 22;
    const y = 2 + i * 56;
    c.fillStyle = i % 2 ? CSS_COLOR.oldPaper : '#ece7da';
    c.beginPath();
    c.moveTo(x, y + (i % 2 ? 14 : 0));
    c.lineTo(x + 60, y + (i % 2 ? 0 : 14));
    c.lineTo(x + 60, y + 78);
    c.lineTo(x, y + 78);
    c.fill();
  }
  c.fillStyle = '#d9d0b8';
  c.fillRect(140, 2, 104, 252);
  c.strokeStyle = '#1b1613';
  c.lineCap = 'round';
  // strokes of a brush that never quite make a letter
  for (let i = 0; i < 15; i++) {
    c.lineWidth = look.rand(3, 9);
    c.beginPath();
    const y = 26 + i * 13;
    const x = 192 + look.rand(-8, 8);
    c.moveTo(x - look.rand(14, 34), y + look.rand(-6, 6));
    c.quadraticCurveTo(x, y + look.rand(-12, 12), x + look.rand(10, 32), y + look.rand(-6, 8));
    c.stroke();
  }
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(192, 18);
  c.lineTo(190, 226);
  c.stroke();
  c.strokeStyle = 'rgba(120,24,18,.7)';
  c.lineWidth = 4;
  c.strokeRect(172, 150, 40, 40);
  c.beginPath();
  c.moveTo(182, 162);
  c.lineTo(204, 162);
  c.moveTo(193, 162);
  c.lineTo(193, 180);
  c.stroke();
  const t = new THREE.CanvasTexture(canvas);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}
interface Paper {
  girth: number;
  w: number; // round the body
  dy: number;
  tilt: number;
  size: number;
  free: number; // s since it came off, -1 while it sticks
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  q: THREE.Quaternion;
  shown: number;
}
const v = new THREE.Vector3();
const u = new THREE.Vector3();
const n = new THREE.Vector3();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const size = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, 1, 0);
const push = new THREE.Vector3();

export function createBinding(): Binding {
  const root = new THREE.Group();
  const straw = new THREE.MeshStandardMaterial({
    color: 0x2c2112,
    roughness: 0.9,
    emissive: 0xffe2b0,
    emissiveIntensity: 0,
  });
  const ropes = new Tubes(WRAPS + STAYS, POINTS, 8, twisted(straw, 46, 3, 0.75), 1);
  const plane = new THREE.PlaneGeometry(1, 1, 1, 5).translate(0, -0.5, 0);
  // a slight curl, so that a paper is not a board
  const at = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getY(i) * 3) * 0.05);
  plane.computeVertexNormals();
  const uv = plane.attributes.uv as THREE.BufferAttribute;
  const side = new Float32Array(PAPERS).map((_, i) => (i < SHIDE ? 0 : 1));
  plane.setAttribute('aSide', new THREE.InstancedBufferAttribute(side, 1));
  const burntBy = new Float32Array(PAPERS);
  const burnt = new THREE.InstancedBufferAttribute(burntBy, 1);
  plane.setAttribute('aBurn', burnt);
  uv.needsUpdate = true;
  const paper = new THREE.MeshStandardMaterial({
    map: paperTexture(), roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5, color: 0x8f8b80, emissive: COLOR.lamplight, emissiveIntensity: 0,
  }); // prettier-ignore
  paper.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aSide,aBurn;varying float vBurn;varying vec2 vOwn;',
      )
      .replace('#include <uv_vertex>', 'vOwn=uv;vUv=vec2(uv.x*.5+aSide*.5,uv.y);vBurn=aBurn;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBurn;varying vec2 vOwn;')
      .replace(
        '#include <emissivemap_fragment>',
        `float line=vBurn*1.5-vOwn.y-.16*sin(vOwn.x*13.+vBurn*7.)*sin(vOwn.x*31.);
        if(line>.12)discard;
        float hot=smoothstep(-.14,.1,line)*step(.001,vBurn);
        diffuseColor.rgb*=1.-smoothstep(-.4,-.02,line)*step(.001,vBurn)*.95;
        totalEmissiveRadiance+=vec3(2.6,.7,.12)*hot*hot;`,
      );
  };
  const papers = new THREE.InstancedMesh(plane, paper, PAPERS);
  papers.frustumCulled = false;
  papers.castShadow = true;
  root.add(ropes.mesh, papers);
  root.visible = false;

  const list: Paper[] = Array.from({ length: PAPERS }, (_, i) => ({
    girth: i % WRAPS,
    w: i * 2.399,
    dy: i < SHIDE ? 0 : look.rand(-0.16, 0.16),
    tilt: look.rand(-0.5, 0.5),
    size: i < SHIDE ? look.rand(0.75, 1.1) : look.rand(0.8, 1.15),
    free: -1,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    shown: 0,
  }));
  const gone = new Float32Array(WRAPS + STAYS); // 0 whole .. 1 torn and dropped
  const last = new Float32Array(WRAPS + STAYS).fill(0);
  let loose = -1; // s since it burst
  let fire = 0;
  let live = false;

  const drop = (p: Paper, body: Body, power: number): void => {
    if (p.free >= 0 || p.shown === 0) return;
    p.free = 0;
    body.rig.place(body.girths[1].bone, u);
    n.subVectors(p.p, u).setY(0).normalize();
    p.v.set(n.x * power + look.rand(-0.5, 0.5), look.rand(0.2, 1) * power, n.z * power + look.rand(-0.5, 0.5));
    p.spin.set(look.rand(-5, 5), look.rand(-5, 5), look.rand(-5, 5));
  };
  let held: Body | null = null;

  const layRopes = (body: Body, h: Hold, dt: number): void => {
    const come = h.bound < 0 ? 0 : step01(h.bound, 0, 0.42);
    const strain = clamp01((BREAKING + 0.12 - h.bind) / (BREAKING + 0.12)) * (1 - h.calm);
    const pull = h.bound >= 0 ? Math.exp(-h.bound * 7) * Math.sin(h.bound * 46) * 0.09 : 0;
    for (let l = 0; l < WRAPS + STAYS; l++) {
      const stay = l >= WRAPS;
      // the ropes to the floor go one after another as the binding runs out
      const order = stay ? BREAKING * (1 - (l - WRAPS) / STAYS) : -1;
      if (stay && h.bound > 0.5 && h.bind < order && h.calm === 0) last[l] = 1;
      if (h.bind > order + 0.1) last[l] = 0;
      if (h.bound >= 0 && h.bound < 0.1) last[l] = 0;
      gone[l] = last[l] === 1 ? Math.min(1, gone[l] + dt * 5) : Math.max(0, gone[l] - dt * 6);
      const g = body.girths[stay ? 1 + (l % 2) : l];
      const thin = Math.min(g.rx, g.rz);
      ropes.radius[l] = (stay ? 0.0135 : Math.min(0.021, thin * 0.13)) * clamp01(come * 3) * (1 - gone[l]);
      for (let p = 0; p < POINTS; p++) {
        const f = p / (POINTS - 1);
        if (stay) {
          const w = ((l - WRAPS + 0.5) / STAYS) * Math.PI * 2 + 0.3;
          body.rig.place(g.bone, v, Math.sin(w) * g.rx, g.dy, Math.cos(w) * g.rz);
          body.rig.place(g.bone, u);
          n.set(v.x - u.x, 0, v.z - u.z).normalize();
          const fx = u.x + n.x * FAR;
          const fz = u.z + n.z * FAR;
          const k = f * come;
          const hum = Math.sin(f * Math.PI) * (Math.sin(h.t * 61 + l * 2) * (0.006 + strain * 0.035) + pull);
          const slack = Math.sin(f * Math.PI) * strain * 0.12;
          ropes.lay(
            l,
            p,
            lerp(fx, v.x, k) + n.z * hum,
            lerp(h.floor + 0.02, v.y, k) - slack,
            lerp(fz, v.z, k) - n.x * hum,
          );
        } else {
          const w = f * Math.PI * 2 * 1.55 * come + l * 1.9;
          const tight = 1.05 + strain * 0.12 * (1 + Math.sin(h.t * 47 + l)) + (1 - come) * 1.4;
          const y = g.dy + (f - 0.5) * 0.1 + Math.sin(w * 1.5 + l) * 0.018;
          body.rig.place(g.bone, v, Math.sin(w) * g.rx * tight, y, Math.cos(w) * g.rz * tight);
          ropes.lay(l, p, v.x, v.y, v.z);
        }
      }
    }
    ropes.draw();
  };
  const stick = (body: Body, h: Hold, i: number, dt: number): void => {
    const p = list[i];
    const zigzag = i < SHIDE;
    // charms come one by one while it is being shot; the zigzags come with the ropes
    const want = zigzag ? (h.bound > 0.25 ? 1 : 0) : h.bind * CHARMS * 1.02 > i - SHIDE + 0.5 ? 1 : 0;
    if (want === 0 && p.shown > 0.5 && p.free < 0) drop(p, body, 0.8);
    if (want === 1 && p.free > 1.6) {
      p.free = -1;
      p.shown = 0;
    }
    if (p.free >= 0) return;
    p.shown = want === 1 ? Math.min(1, p.shown + dt * 9) : 0;
    const g = body.girths[p.girth];
    const w = p.w + (zigzag ? 0 : 0.4);
    const out = zigzag ? 1.12 : 1.03;
    body.rig.place(g.bone, v, Math.sin(w) * g.rx * out, g.dy + p.dy, Math.cos(w) * g.rz * out);
    body.rig.place(g.bone, u, 0, g.dy + p.dy, 0);
    n.subVectors(v, u).setY(0).normalize();
    p.p.copy(v);
    const sway = zigzag
      ? Math.sin(h.t * 2.1 + i) * 0.16 + (h.calm < 1 ? Math.sin(h.t * 43 + i * 3) * 0.1 * (1 - h.bind) : 0)
      : 0;
    q.setFromAxisAngle(DOWN, Math.atan2(n.x, n.z));
    p.q.copy(q).multiply(q.setFromEuler(e.set(-sway - (zigzag ? 0.12 : 0.05), 0, p.tilt * (zigzag ? 0.3 : 1))));
  };
  const flutter = (p: Paper, h: Hold, dt: number): void => {
    p.free += dt;
    const rests = p.p.y < h.floor + 0.02;
    if (rests) {
      p.v.set(0, 0, 0);
      p.q.slerp(q.setFromEuler(e.set(-Math.PI / 2, 0, p.w)), ease(12, dt));
      return;
    }
    p.v.multiplyScalar(Math.exp(-2.6 * dt));
    p.v.y -= 2.1 * dt;
    p.v.x += Math.sin(p.free * 5 + p.w) * 1.5 * dt;
    p.v.z += Math.cos(p.free * 4 + p.w * 2) * 1.5 * dt;
    p.p.addScaledVector(p.v, dt);
    const s = Math.exp(-p.free * 0.7) * dt;
    p.q.multiply(q.setFromEuler(e.set(p.spin.x * s, p.spin.y * s, p.spin.z * s)));
  };

  return {
    root,
    update(body, h, dt) {
      if (!live && (h.bind > 0.01 || h.bound >= 0)) {
        live = true;
        for (const p of list) Object.assign(p, { free: -1, shown: 0 });
        burntBy.fill(0);
        burnt.needsUpdate = true;
        fire = 0;
      }
      // bound again after it broke loose: new ropes
      if (loose >= 0 && ((h.bound >= 0 && h.bound < 0.1 && loose > 0.2) || (h.bind > 0.01 && loose > 1.6))) {
        loose = -1;
        fire = 0;
        for (const p of list) if (p.free >= 0) Object.assign(p, { free: -1, shown: 0 });
        burntBy.fill(0);
        burnt.needsUpdate = true;
      }
      root.visible = live;
      if (!live) return;
      held = body;
      if (loose >= 0) {
        loose += dt;
        ropes.mesh.visible = true;
        if (dt > 0) for (let i = 0; i < 2; i++) ropes.hang(1 / 120, h.floor + 0.015, push, 0.985);
        // a rope that has been torn has no owner for its first point either
        for (let l = 0; l < ropes.lines; l++) {
          ropes.point(l, 1, v);
          ropes.root(l, v.set(v.x, Math.max(h.floor + 0.015, v.y), v.z));
          ropes.radius[l] *= loose > 1.1 ? Math.exp(-3 * dt) : 1;
        }
        ropes.draw();
        if (fire > 0) fire = Math.min(1.2, fire + dt * 0.75);
      } else {
        ropes.mesh.visible = h.bound >= 0;
        if (h.bound >= 0) layRopes(body, h, dt);
      }
      straw.emissiveIntensity = h.calm * 0.06;
      paper.emissiveIntensity = h.calm * 0.09;
      let any = h.bind > 0.01 || h.bound >= 0 || (loose >= 0 && loose < 3);
      for (let i = 0; i < PAPERS; i++) {
        const p = list[i];
        if (loose < 0) stick(body, h, i, dt);
        if (p.free >= 0) flutter(p, h, dt);
        const fade = p.free > 4 ? clamp01(5 - p.free) : 1;
        if (p.free >= 0 && fade > 0) any = true;
        const s = p.shown * p.size * fade;
        const wide = i < SHIDE ? 0.11 : 0.09;
        const long = i < SHIDE ? 0.25 : 0.24;
        papers.setMatrixAt(i, m.compose(p.p, p.q, size.set(wide * s, long * (2 - p.shown) * s, wide * s)));
        if (fire > 0) burnt.setX(i, clamp01(fire - (i % 7) * 0.05));
      }
      papers.instanceMatrix.needsUpdate = true;
      if (fire > 0) burnt.needsUpdate = true;
      if (!any) {
        live = false;
        loose = -1;
      }
    },
    burst(burn) {
      if (!live || !held) return;
      const body = held;
      loose = 0;
      fire = burn ? 0.001 : 0;
      ropes.length.fill(1.3);
      // whip outwards: the hanging lines read their speed from where they were
      const c = body.rig.place(body.girths[1].bone, new THREE.Vector3());
      ropes.kick((x, y, z, out) => {
        n.set(x - c.x, 0.25 + (y - c.y) * 0.4, z - c.z).normalize();
        out.copy(n).multiplyScalar(look.rand(2.2, 5));
      });
      for (const p of list) drop(p, body, look.rand(1.4, 3.6));
    },
    clear() {
      live = false;
      loose = -1;
      root.visible = false;
    },
  };
}
