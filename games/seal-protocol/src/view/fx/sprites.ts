// Soft things that face the camera: smoke, glows, flashes. One call draws them all; light and dark ones share it because
// each says how much of what is behind it it covers.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './air.ts';
import { look } from '../haunt/look.ts';

export type Rgb = [number, number, number];
export const SOFT = 0;
export const SMOKE = 1;
export const STAR = 2;
export const HALO = 3;
export interface Sprite {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  from: number; // m across at birth
  to: number;
  turn: number;
  spin: number;
  t: number;
  life: number; // s; 0 when it is free
  color: Rgb;
  alpha: number;
  cover: number; // 0 only adds light .. 1 hides what is behind
  lit: number; // 1: seen by the light around it, 0: by its own
  drag: number;
  tile: number;
}
const CAP = 380;

function atlas(): THREE.Texture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s * 4;
  canvas.height = s;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas context is not available');
  const image = c.createImageData(s * 4, s);
  const blobs = Array.from({ length: 18 }, () => [look.rand(-0.45, 0.45), look.rand(-0.45, 0.45), look.rand(0.2, 0.5)]);
  const spikes = Array.from({ length: 9 }, () => [look.rand(0, 6.28), look.rand(0.35, 1), look.rand(16, 60)]);
  for (let j = 0; j < s; j++) {
    for (let i = 0; i < s * 4; i++) {
      const tile = Math.floor(i / s);
      const x = ((i % s) / (s - 1)) * 2 - 1;
      const y = (j / (s - 1)) * 2 - 1;
      const r = Math.hypot(x, y);
      const rim = Math.max(0, 1 - r);
      let a = rim * rim;
      if (tile === SMOKE) {
        a = 0;
        for (const [bx, by, br] of blobs) {
          const d = Math.hypot(x - bx, y - by) / br;
          if (d < 1) a += (1 - d) * (1 - d) * 0.6;
        }
        a = Math.min(1, a) * Math.min(1, rim * 3);
      } else if (tile === STAR) {
        const w = Math.atan2(y, x);
        a = rim ** 5 * 1.5;
        for (const [at, long, sharp] of spikes)
          a += Math.max(0, Math.cos(w - at)) ** sharp * Math.max(0, 1 - r / long) ** 1.6;
        a = Math.min(1, a);
      } else if (tile === HALO) a = Math.exp(-(((r - 0.78) / 0.075) ** 2));
      const k = (j * s * 4 + i) * 4;
      image.data[k] = 255;
      image.data[k + 1] = 255;
      image.data[k + 2] = 255;
      image.data[k + 3] = Math.round(a * 255);
    }
  }
  c.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}
export interface Sprites {
  mesh: THREE.Mesh;
  add: (tile: number, x: number, y: number, z: number, life: number) => Sprite; // the caller sets the rest
  update: (dt: number) => void;
}
export function createSprites(fog: THREE.FogExp2 | null): Sprites {
  const g = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  g.index = plane.index;
  g.setAttribute('position', plane.attributes.position);
  g.setAttribute('uv', plane.attributes.uv);
  const make = (n: number, name: string): THREE.InstancedBufferAttribute => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const place = make(4, 'iPlace');
  const tint = make(4, 'iTint');
  const more = make(4, 'iMore'); // turn, cover, lit, tile
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...AIR, map: { value: atlas() }, uFog: { value: fog?.density ?? 0 } },
    vertexShader: `
      attribute vec4 iPlace,iTint,iMore;
      varying vec2 vUv;varying vec4 vC;varying float vCover,vNear;
      uniform float uFog;
      ${AIR_GLSL}
      void main(){
        vec4 m=viewMatrix*vec4(iPlace.xyz,1.);
        float s=sin(iMore.x),c=cos(iMore.x);
        m.xy+=mat2(c,s,-s,c)*position.xy*iPlace.w;
        m.z+=iPlace.w*.18; // in front of the wall it was born on
        vUv=vec2((uv.x*.98+.01+iMore.w)*.25,uv.y);
        float haze=exp(-uFog*uFog*m.z*m.z);
        vC=vec4(iTint.rgb*mix(vec3(1.),airLight(iPlace.xyz),iMore.z)*haze,iTint.a);
        vCover=iMore.y;
        vNear=smoothstep(.15,.7,-m.z);
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;varying vec4 vC;varying float vCover,vNear;
      void main(){
        float a=texture2D(map,vUv).a*vC.a*vNear;
        if(a<.003)discard;
        gl_FragColor=vec4(vC.rgb*a,a*vCover);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const pool: Sprite[] = Array.from({ length: CAP }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 0, to: 0, turn: 0, spin: 0, t: 0, life: 0, color: [1, 1, 1], alpha: 1,
    cover: 0, lit: 0, drag: 0, tile: 0,
  })); // prettier-ignore
  let next = 0;
  return {
    mesh,
    add(tile, x, y, z, life) {
      const s = pool[next];
      next = (next + 1) % CAP;
      Object.assign(s, {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        t: 0,
        life,
        spin: 0,
        alpha: 1,
        cover: 0,
        lit: 0,
        drag: 2,
        tile,
      });
      s.turn = look.rand(0, 6.28);
      s.from = 0.1;
      s.to = 0.1;
      return s;
    },
    update(dt) {
      let n = 0;
      for (const s of pool) {
        if (s.life <= 0) continue;
        s.t += dt;
        if (s.t >= s.life) {
          s.life = 0;
          continue;
        }
        const keep = Math.exp(-s.drag * dt);
        s.vx *= keep;
        s.vy *= keep;
        s.vz *= keep;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.turn += s.spin * dt;
        const u = s.t / s.life;
        const grown = 1 - (1 - u) * (1 - u);
        place.setXYZW(n, s.x, s.y, s.z, s.from + (s.to - s.from) * grown);
        const a = s.alpha * (s.cover > 0.4 ? Math.min(1, u * 8) * (1 - u) : (1 - u) * (1 - u));
        tint.setXYZW(n, s.color[0], s.color[1], s.color[2], a);
        more.setXYZW(n, s.turn, s.cover, s.lit, s.tile);
        n++;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      place.needsUpdate = true;
      tint.needsUpdate = true;
      more.needsUpdate = true;
    },
  };
}
