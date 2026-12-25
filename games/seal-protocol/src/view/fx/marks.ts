// What rounds leave on walls, floors and glass, and the charms that stick there and burn. The oldest make room.
import * as THREE from 'three';
import { AIR } from './air.ts';
import { look } from '../haunt/look.ts';
import type { Stuff } from './surface.ts';

export type MarkKind = Stuff | 'salt' | 'charm' | 'wet';
const TILE: Record<MarkKind, number> = { plaster: 0, wood: 1, glass: 2, salt: 3, charm: 4, metal: 5, wet: 6 };
const TILES = 8;
const CAP = 96;
const S = 128;

function atlas(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S * TILES;
  canvas.height = S;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas context is not available');
  const blot = (x: number, y: number, r: number, color: string, soft = 0.2, rough = 0.25): void => {
    const g = c.createRadialGradient(x, y, r * (1 - soft), x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i <= 26; i++) {
      const w = (i / 26) * Math.PI * 2;
      const l = r * (1 - look.rand(0, rough));
      c.lineTo(x + Math.cos(w) * l, y + Math.sin(w) * l);
    }
    c.fill();
  };
  const at = (kind: MarkKind): number => TILE[kind] * S + S / 2;
  const m = S / 2;
  // plaster: a pale crater with a dark hole and cracks
  blot(at('plaster'), m, 58, 'rgba(26,24,20,0.35)', 0.9);
  blot(at('plaster'), m, 34, 'rgba(196,190,174,1)', 0.1, 0.4);
  blot(at('plaster') + 2, m + 2, 22, 'rgba(120,114,100,1)', 0.2, 0.3);
  blot(at('plaster'), m, 11, 'rgba(8,7,6,1)', 0.1);
  c.strokeStyle = 'rgba(16,14,12,.85)';
  for (let i = 0; i < 6; i++) {
    c.lineWidth = look.rand(0.8, 2);
    let [x, y] = [at('plaster'), m];
    const w = look.rand(0, 6.28);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += Math.cos(w + look.rand(-0.6, 0.6)) * 11;
      y += Math.sin(w + look.rand(-0.6, 0.6)) * 11;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  // wood: long splinters along the grain
  for (let i = 0; i < 26; i++) {
    const x = at('wood') + look.rand(-13, 13);
    const l = look.rand(12, 52) * (1 - Math.abs(x - at('wood')) / 18);
    c.fillStyle = i % 3 ? 'rgba(150,104,60,.95)' : 'rgba(24,14,8,.95)';
    c.beginPath();
    c.moveTo(x - 2, m);
    c.lineTo(x + look.rand(-1, 1), m - l);
    c.lineTo(x + 2.4, m);
    c.lineTo(x + look.rand(-1, 1), m + l * look.rand(0.5, 1));
    c.fill();
  }
  blot(at('wood'), m, 10, 'rgba(6,4,3,1)', 0.1);
  // glass: rays and rings
  c.lineWidth = 1.4;
  const rays = Array.from({ length: 13 }, (_, i) => (i / 13) * 6.28 + look.rand(-0.15, 0.15));
  c.strokeStyle = 'rgba(214,230,240,.9)';
  for (const w of rays) {
    const l = look.rand(34, 61);
    c.beginPath();
    c.moveTo(at('glass') + Math.cos(w) * 5, m + Math.sin(w) * 5);
    c.lineTo(at('glass') + Math.cos(w + 0.06) * l, m + Math.sin(w + 0.06) * l);
    c.stroke();
  }
  for (const r of [14, 25, 39]) {
    c.beginPath();
    for (const w of [...rays, rays[0]])
      c.lineTo(at('glass') + Math.cos(w) * r * look.rand(0.85, 1.1), m + Math.sin(w) * r * look.rand(0.85, 1.1));
    c.stroke();
  }
  blot(at('glass'), m, 8, 'rgba(6,9,14,1)', 0.1);
  // salt: a white burst of grains
  blot(at('salt'), m, 40, 'rgba(236,240,244,0.5)', 0.95);
  for (let i = 0; i < 260; i++) {
    const w = look.rand(0, 6.28);
    const r = 60 * look.next() ** 0.7;
    c.fillStyle = `rgba(244,247,250,${1 - r / 70})`;
    c.fillRect(at('salt') + Math.cos(w) * r, m + Math.sin(w) * r, look.rand(1, 3.4), look.rand(1, 3.4));
  }
  blot(at('salt'), m, 7, 'rgba(30,30,30,1)', 0.2);
  // charm: a strip of paper with brush strokes
  c.fillStyle = 'rgba(222,213,190,1)';
  c.fillRect(at('charm') - 24, 4, 48, 120);
  c.strokeStyle = 'rgba(24,18,15,1)';
  for (let i = 0; i < 11; i++) {
    c.lineWidth = look.rand(2, 5);
    c.beginPath();
    c.moveTo(at('charm') - look.rand(5, 17), 16 + i * 9);
    c.lineTo(at('charm') + look.rand(5, 17), 14 + i * 9 + look.rand(-3, 4));
    c.stroke();
  }
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(at('charm'), 10);
  c.lineTo(at('charm'), 112);
  c.stroke();
  // metal: a dent with a bright lip
  blot(at('metal'), m, 26, 'rgba(18,18,20,0.8)', 0.6);
  blot(at('metal') - 1, m - 1, 13, 'rgba(190,190,196,1)', 0.2);
  blot(at('metal') + 1, m + 1, 10, 'rgba(10,10,11,1)', 0.2);
  // wet: the stain of what was washed away
  blot(at('wet'), m, 60, 'rgba(10,10,14,0.5)', 0.8, 0.12);
  const t = new THREE.CanvasTexture(canvas);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const n = new THREE.Vector3();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const turn = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);

export interface Marks {
  mesh: THREE.InstancedMesh;
  add: (
    kind: MarkKind,
    at: { x: number; y: number; z: number },
    nx: number,
    ny: number,
    nz: number,
    size: number,
  ) => void;
}
export function createMarks(): Marks {
  const g = new THREE.PlaneGeometry(1, 1);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2); // tile, when it was made
  g.setAttribute('aKind', kind);
  const material = new THREE.MeshStandardMaterial({
    map: atlas(), roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }); // prettier-ignore
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: AIR.uTime });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aKind;varying vec2 vOwn,vKind;')
      .replace('#include <uv_vertex>', `vOwn=uv;vKind=aKind;vUv=vec2((uv.x*.98+.01+aKind.x)/${TILES}.,uv.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOwn,vKind;uniform float uTime;')
      .replace(
        '#include <emissivemap_fragment>',
        `if(vKind.x>3.5&&vKind.x<4.5){
          // a charm holds for a moment, then burns upwards from its foot
          float age=(uTime-vKind.y-.55)*.7;
          float left=vOwn.y+.07*sin(vOwn.x*40.)*sin(vOwn.x*17.+vKind.y)-age;
          if(left<0.)discard;
          float hot=smoothstep(.1,.0,left)*step(0.,age);
          diffuseColor.rgb*=mix(.08,1.,smoothstep(.03,.3,left));
          totalEmissiveRadiance+=vec3(3.,.8,.13)*hot;
        }`,
      );
  };
  const mesh = new THREE.InstancedMesh(g, material, CAP);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  mesh.count = 0;
  let next = 0;
  return {
    mesh,
    add(what, at, nx, ny, nz, size) {
      n.set(nx, ny, nz);
      q.setFromUnitVectors(Z, n);
      // splinters follow the boards and charms hang nearly straight; the rest may lie any way
      const w = what === 'charm' ? look.rand(-0.3, 0.3) : what === 'wood' ? look.rand(-0.06, 0.06) : look.rand(0, 6.28);
      q.multiply(turn.setFromAxisAngle(Z, w));
      const k = size * look.rand(0.85, 1.15);
      p.set(at.x, at.y, at.z).addScaledVector(n, 0.006 + (next % 5) * 0.001);
      mesh.setMatrixAt(next, m4.compose(p, q, s.set(k, k, k)));
      kind.setXY(next, TILE[what], AIR.uTime.value);
      kind.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      next = (next + 1) % CAP;
      mesh.count = Math.min(CAP, Math.max(mesh.count, next === 0 ? CAP : next));
    },
  };
}
