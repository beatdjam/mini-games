// Thin lines of light: tracers and sparks.
import * as THREE from 'three';
import type { Rgb } from './sprites.ts';

export interface Streak {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wide: number;
  tail: number; // s of its flight that are seen as its length
  far: number; // m it may still go
  t: number;
  life: number;
  color: Rgb;
  pull: number;
  floor: number;
}
const CAP = 150;
export interface Streaks {
  mesh: THREE.Mesh;
  add: (x: number, y: number, z: number, life: number) => Streak;
  update: (dt: number) => void;
}
export function createStreaks(): Streaks {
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
  const head = make(4, 'iHead');
  const tail = make(3, 'iTail');
  const tint = make(3, 'iTint');
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 iHead;attribute vec3 iTail,iTint;
      varying vec2 vUv;varying vec3 vC;
      void main(){
        vUv=uv;vC=iTint;
        vec4 h=viewMatrix*vec4(iHead.xyz,1.),t=viewMatrix*vec4(iTail,1.);
        vec4 p=mix(t,h,uv.y);
        vec3 along=normalize(h.xyz-t.xyz+vec3(0.,0.,1e-4));
        vec3 side=normalize(cross(along,normalize(p.xyz)));
        // never thinner than about a pixel, or it breaks up far away
        p.xyz+=side*position.x*max(iHead.w,-p.z*.0016);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 vUv;varying vec3 vC;
      void main(){float e=1.-abs(vUv.x*2.-1.);gl_FragColor=vec4(vC*e*e*vUv.y*vUv.y,1.);}`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  const pool: Streak[] = Array.from({ length: CAP }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wide: 0, tail: 0, far: 0, t: 0, life: 0, color: [1, 1, 1], pull: 0, floor: 0,
  })); // prettier-ignore
  let next = 0;
  return {
    mesh,
    add(x, y, z, life) {
      const s = pool[next];
      next = (next + 1) % CAP;
      Object.assign(s, {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        wide: 0.012,
        tail: 0.03,
        far: 99,
        t: 0,
        life,
        pull: 0,
        floor: -99,
      });
      return s;
    },
    update(dt) {
      let n = 0;
      for (const s of pool) {
        if (s.life <= 0) continue;
        s.t += dt;
        const speed = Math.hypot(s.vx, s.vy, s.vz);
        if (s.t >= s.life || s.far <= -speed * s.tail) {
          s.life = 0;
          continue;
        }
        s.vy -= s.pull * dt;
        const go = Math.min(1, Math.max(0, s.far) / Math.max(speed * dt, 1e-6));
        s.x += s.vx * dt * go;
        s.y += s.vy * dt * go;
        s.z += s.vz * dt * go;
        s.far -= speed * dt;
        if (s.y < s.floor + 0.01 && s.vy < 0) {
          s.y = s.floor + 0.01;
          s.vy *= -0.42;
          s.vx *= 0.7;
          s.vz *= 0.7;
        }
        // the tail catches up once the head has arrived
        const long = s.far > 0 ? Math.min(s.tail, s.t) : Math.max(0, s.tail + s.far / Math.max(speed, 1e-6));
        head.setXYZW(n, s.x, s.y, s.z, s.wide);
        tail.setXYZ(n, s.x - s.vx * long, s.y - s.vy * long, s.z - s.vz * long);
        const k = 1 - (s.t / s.life) ** 2;
        tint.setXYZ(n, s.color[0] * k, s.color[1] * k, s.color[2] * k);
        n++;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      head.needsUpdate = true;
      tail.needsUpdate = true;
      tint.needsUpdate = true;
    },
  };
}
