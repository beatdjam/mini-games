// Camera-facing particles (fire, smoke, sparks, tracers). All of them live in instanced buffers.
import * as THREE from 'three';
import { lookRoll } from '../../logic/dice.ts';
import { clamp } from '../../logic/math.ts';

export type Rgb = [number, number, number];

export interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  s0: number;
  s1: number;
  r: number;
  vr: number;
  t: number;
  l: number;
  c: Rgb;
  a: number;
  drag: number;
  wind?: number; // smoke drifts sideways; fire does not
}

export interface QuadSystem {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  A: Float32Array;
  C: Float32Array;
  D: Float32Array;
  a: THREE.InstancedBufferAttribute;
  c: THREE.InstancedBufferAttribute;
  d: THREE.InstancedBufferAttribute;
  cap: number;
  list: Puff[];
  fog: THREE.Color;
}

export interface StreakSystem {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  A: Float32Array;
  B: Float32Array;
  C: Float32Array;
  a: THREE.InstancedBufferAttribute;
  b: THREE.InstancedBufferAttribute;
  c: THREE.InstancedBufferAttribute;
  n: number;
  cap: number;
}

interface Blob {
  x: number;
  y: number;
  r: number;
}

function createPuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is not available');
  const image = context.createImageData(128, 128);
  const blobs: Blob[] = Array.from({ length: 16 }, () => ({
    x: 64 + (lookRoll() - 0.5) * 56,
    y: 64 + (lookRoll() - 0.5) * 56,
    r: 14 + lookRoll() * 22,
  }));
  for (let j = 0; j < 128; j++) {
    for (let i = 0; i < 128; i++) {
      let v = 0;
      for (const blob of blobs) {
        const d = Math.hypot(i - blob.x, j - blob.y) / blob.r;
        if (d < 1) v += (1 - d) * (1 - d) * 0.7;
      }
      const edge = clamp(1 - Math.hypot(i - 64, j - 64) / 62, 0, 1);
      const alpha = clamp(v, 0, 1) * Math.min(1, edge * 2.4);
      const k = (j * 128 + i) * 4;
      const level = 150 + 105 * clamp(v * 0.8 + (64 - j) / 160, 0, 1);
      image.data[k] = level;
      image.data[k + 1] = level;
      image.data[k + 2] = level;
      image.data[k + 3] = alpha * 255;
    }
  }
  context.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

// The shared puff sprite. It is built once at module load so the random blob shape stays the same.
export const puffTexture = createPuffTexture();

export function createQuadSystem(cap: number, additive: boolean): QuadSystem {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.attributes.position = plane.attributes.position;
  geometry.attributes.uv = plane.attributes.uv;
  const A = new Float32Array(cap * 4);
  const C = new Float32Array(cap * 4);
  const D = new Float32Array(cap);
  const a = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.InstancedBufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage);
  const d = new THREE.InstancedBufferAttribute(D, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('iA', a);
  geometry.setAttribute('iC', c);
  geometry.setAttribute('iR', d);
  geometry.instanceCount = 0;
  const fog = new THREE.Color();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      t: { value: puffTexture },
      fog: { value: fog },
    },
    vertexShader: `
      attribute vec4 iA,iC;
      attribute float iR;
      varying vec2 vU;
      varying vec4 vC;
      varying float vD;
      void main(){
        vU=uv;
        vC=iC;
        vec4 m=modelViewMatrix*vec4(iA.xyz,1.);
        float s=sin(iR),c=cos(iR);
        m.xy+=mat2(c,s,-s,c)*position.xy*iA.w;
        vD=-m.z;
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform sampler2D t;
      uniform vec3 fog;
      varying vec2 vU;
      varying vec4 vC;
      varying float vD;
      void main(){
        vec4 k=texture2D(t,vU);
        float a=k.a*vC.a*smoothstep(.6,4.,vD);
        if(a<.004)discard;
        vec3 c=vC.rgb*k.rgb;
        ${additive ? '// a dying flame breaks up: only its brightest parts are left at the end\n a*=mix(smoothstep(.25,1.05,k.r*k.a),1.,min(1.,vC.a*2.2));gl_FragColor=vec4(c*a,1.);' : 'c=mix(c,fog,1.-exp(-vD*vD*.00009));gl_FragColor=vec4(c,a);'}
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = additive ? 6 : 5;
  return { mesh, A, C, D, a, c, d, cap, list: [], fog };
}

// `rush`: 0..1, the blur of a charge. It turns the thin tracers far away into tiles, so they fade out meanwhile.
export function createStreakSystem(cap: number, rush: { value: number }): StreakSystem {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.attributes.position = plane.attributes.position;
  geometry.attributes.uv = plane.attributes.uv;
  const A = new Float32Array(cap * 4);
  const B = new Float32Array(cap * 3);
  const C = new Float32Array(cap * 3);
  const a = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(B, 3).setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.InstancedBufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('iA', a);
  geometry.setAttribute('iB', b);
  geometry.setAttribute('iC', c);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uRush: rush },
    vertexShader: `
      uniform float uRush;
      attribute vec4 iA;
      attribute vec3 iB,iC;
      varying vec2 vU;
      varying vec3 vC;
      void main(){
        vU=uv;
        vC=iC;
        vec4 h=modelViewMatrix*vec4(iA.xyz,1.),t=modelViewMatrix*vec4(iA.xyz-iB,1.);
        vec4 p=mix(t,h,uv.y);
        vC*=1.-min(1.,uRush*12.)*smoothstep(15.,35.,-h.z);
        vec3 ax=normalize(h.xyz-t.xyz+vec3(0,0,1e-4));
        vec3 sd=normalize(cross(ax,normalize(p.xyz)));
        p.xyz+=sd*position.x*iA.w;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader: `
      varying vec2 vU;
      varying vec3 vC;
      void main(){
        float e=1.-abs(vU.x*2.-1.);
        gl_FragColor=vec4(vC*e*e*vU.y,1.);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, A, B, C, a, b, c, n: 0, cap };
}

export function put3(to: Float32Array, i: number, x: number, y: number, z: number): void {
  to[i * 3] = x;
  to[i * 3 + 1] = y;
  to[i * 3 + 2] = z;
}
export function put4(to: Float32Array, i: number, x: number, y: number, z: number, w: number): void {
  to[i * 4] = x;
  to[i * 4 + 1] = y;
  to[i * 4 + 2] = z;
  to[i * 4 + 3] = w;
}

export function pushParticle(system: QuadSystem, particle: Puff): void {
  if (system.list.length >= system.cap) system.list.shift();
  system.list.push(particle);
}

// Sends the first `count` instances to the GPU, not the whole buffer.
export function upload(count: number, ...attributes: THREE.BufferAttribute[]): void {
  if (!count) return; // (an empty range would send everything)
  for (const attribute of attributes) {
    attribute.updateRange.count = count * attribute.itemSize;
    attribute.needsUpdate = true;
  }
}

export function flowParticles(system: QuadSystem, dt: number, additive: boolean, wind: number): void {
  const list = system.list;
  let count = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.t += dt;
    if (p.t >= p.l) continue;
    const damping = Math.exp(-p.drag * dt);
    p.vx *= damping;
    p.vy *= damping;
    p.vz *= damping;
    if (p.wind) p.x += wind * dt * Math.min(1, p.t);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.r += p.vr * dt;
    const u = p.t / p.l;
    const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
    const alpha = p.a * (additive ? (1 - u) * (1 - u) : Math.min(1, u * 7) * (1 - u));
    put4(system.A, count, p.x, p.y, p.z, s);
    const fade = additive ? 1 - u * 0.75 : 1;
    put4(system.C, count, p.c[0], p.c[1] * fade, p.c[2] * fade, alpha);
    system.D[count] = p.r;
    list[count] = p;
    count++;
  }
  list.length = count;
  system.mesh.geometry.instanceCount = count;
  system.mesh.visible = count > 0;
  upload(count, system.a, system.c, system.d);
}
