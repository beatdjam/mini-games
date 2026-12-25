// Circles that run out over the floor: the sound of the bell, the altar at work, a binding that breaks.
import * as THREE from 'three';
import type { Rgb } from './sprites.ts';

const CAP = 10;
export interface Rings {
  mesh: THREE.Mesh;
  add: (x: number, y: number, z: number, far: number, life: number, color: Rgb, wait?: number, sharp?: number) => void;
  update: (dt: number) => void;
}
export function createRings(): Rings {
  const g = new THREE.InstancedBufferGeometry();
  // two rings of points; the shader sets their radius
  const steps = 72;
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    for (const r of [0, 1]) at.push((i / steps) * Math.PI * 2, r, 0);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPlace', place);
  g.setAttribute('iTint', tint);
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 iPlace,iTint;varying float vR,vW;varying vec4 vC;
        void main(){
          float wide=iTint.w;
          float r=max(0.,iPlace.w+(position.y-1.)*wide);
          vR=position.y;vW=position.x;vC=vec4(iTint.rgb,iPlace.w);
          gl_Position=projectionMatrix*viewMatrix*vec4(iPlace.xyz+vec3(cos(position.x)*r,sin(position.x*9.+iPlace.w*4.)*.012,sin(position.x)*r),1.);
        }`,
      fragmentShader: `
        varying float vR,vW;varying vec4 vC;
        void main(){
          float front=smoothstep(1.,.93,vR)*pow(vR,3.);
          float ripple=.55+.45*sin(vR*26.);
          float broken=.72+.28*sin(vW*23.+vC.w*2.)*sin(vW*7.);
          gl_FragColor=vec4(vC.rgb*front*ripple*broken,1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const pool = Array.from({ length: CAP }, () => ({
    x: 0, y: 0, z: 0, far: 0, life: 0, t: 0, sharp: 1, color: [1, 1, 1] as Rgb,
  })); // prettier-ignore
  let next = 0;
  return {
    mesh,
    add(x, y, z, far, life, color, wait = 0, sharp = 1) {
      Object.assign(pool[next], { x, y, z, far, life, color, t: -wait, sharp });
      next = (next + 1) % CAP;
    },
    update(dt) {
      let n = 0;
      for (const r of pool) {
        if (r.life <= 0) continue;
        r.t += dt;
        if (r.t >= r.life) r.life = 0;
        if (r.t < 0 || r.life <= 0) continue;
        const u = r.t / r.life;
        const out = 1 - (1 - u) ** 2;
        const k = (1 - u) ** 1.5;
        place.setXYZW(n, r.x, r.y, r.z, out * r.far);
        tint.setXYZW(n, r.color[0] * k, r.color[1] * k, r.color[2] * k, (0.25 + out * r.far * 0.22) / r.sharp);
        n++;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      place.needsUpdate = true;
      tint.needsUpdate = true;
    },
  };
}
