// Small flat things that tumble: paper, ash, splinters, glass, salt. They fall, lie on the floor for a while, and fade.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './air.ts';
import { look } from '../haunt/look.ts';
import type { Rgb } from './sprites.ts';

export type FlakeKind = 'paper' | 'ash' | 'chip' | 'glass' | 'salt' | 'cloth';
const SHAPE: Record<FlakeKind, number> = { paper: 0, ash: 1, chip: 2, glass: 3, salt: 4, cloth: 1 };
// how hard each falls (m/s2), how much the air holds it, how much it flutters
const FALL: Record<FlakeKind, [number, number, number]> = {
  paper: [1.5, 2.4, 1.7],
  ash: [-0.12, 1.5, 0.9],
  chip: [9, 0.5, 0],
  glass: [9.5, 0.3, 0],
  salt: [6, 1.2, 0],
  cloth: [2.4, 2, 1.2],
};
export interface Flake {
  kind: FlakeKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ax: number; // the axis it tumbles about
  ay: number;
  az: number;
  w: number; // rad
  spin: number;
  wide: number;
  long: number;
  t: number;
  life: number;
  color: Rgb;
  glow: number; // its own light, on top of what falls on it
  burn: number; // 0, or how fast it burns away (1/s)
  lift: number; // m/s2 upwards, for what is carried away
  floor: number;
}
const CAP = 520;

export interface Flakes {
  mesh: THREE.Mesh;
  add: (kind: FlakeKind, x: number, y: number, z: number, life: number, size: number) => Flake;
  update: (dt: number) => void;
}
export function createFlakes(fog: THREE.FogExp2 | null): Flakes {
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
  const place = make(4, 'iPlace'); // and the turn
  const axis = make(4, 'iAxis'); // and the shape
  const tint = make(4, 'iTint'); // and its own light
  const size = make(4, 'iSize'); // wide, long, alpha, burnt
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { ...AIR, uFog: { value: fog?.density ?? 0 } },
    vertexShader: `
      attribute vec4 iPlace,iAxis,iTint,iSize;
      varying vec2 vUv;varying vec3 vC;varying vec4 vMore;
      uniform float uFog;
      ${AIR_GLSL}
      vec3 turn(vec3 v){float c=cos(iPlace.w),s=sin(iPlace.w);vec3 k=iAxis.xyz;
        return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
      void main(){
        vUv=uv-.5;
        vec3 at=vec3(position.x*iSize.x,position.y*iSize.y,position.x*position.y*iSize.x*.8);
        vec3 p=iPlace.xyz+turn(at);
        vec3 n=turn(vec3(0.,0.,1.));
        vec3 away=normalize(p-uTorch);
        float face=.35+.65*abs(dot(n,away));
        vec4 m=viewMatrix*vec4(p,1.);
        // a wet glint when a splinter of glass turns past the light
        float glint=iAxis.w>2.5&&iAxis.w<3.5?pow(abs(dot(n,normalize(away+normalize(p-cameraPosition)))),40.)*9.:0.;
        vC=(iTint.rgb*(airLight(p)*(face+glint)+iTint.w))*exp(-uFog*uFog*m.z*m.z);
        vMore=vec4(iAxis.w,iSize.z*smoothstep(.35,1.3,-m.z),iSize.w,iPlace.x*7.3+iAxis.x*31.);
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      varying vec2 vUv;varying vec3 vC;varying vec4 vMore;
      float wave(float a){return sin(a+vMore.w)*.5+sin(a*2.3+vMore.w*1.7)*.3+sin(a*4.1+vMore.w*.6)*.2;}
      void main(){
        float r=length(vUv),w=atan(vUv.y,vUv.x);
        float kind=vMore.x;
        if(kind>.5&&kind<1.5&&r>.4+wave(w*2.)*.13)discard;
        if(kind>1.5&&kind<3.5&&abs(vUv.x)*2.>.5-vUv.y+wave(vUv.y*9.)*.12)discard;
        if(kind>3.5&&r>.36)discard;
        vec3 c=vC;
        float burnt=vMore.z;
        if(burnt>0.){
          float left=vUv.y+.5+wave(vUv.x*8.)*.09-burnt*1.25+.1;
          if(left<0.)discard;
          c=mix(vec3(3.2,.85,.14),c*mix(.1,1.,smoothstep(.04,.3,left)),smoothstep(.0,.09,left));
        }
        gl_FragColor=vec4(c,vMore.y);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const pool: Flake[] = Array.from({ length: CAP }, () => ({
    kind: 'ash', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 1, ay: 0, az: 0, w: 0, spin: 0, wide: 0, long: 0, t: 0, life: 0,
    color: [1, 1, 1], glow: 0, burn: 0, lift: 0, floor: 0,
  })); // prettier-ignore
  let next = 0;
  return {
    mesh,
    add(kind, x, y, z, life, across) {
      const f = pool[next];
      next = (next + 1) % CAP;
      Object.assign(f, { kind, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life, glow: 0, burn: 0, lift: 0, floor: -99 });
      const a = look.rand(0, 6.28);
      const u = look.rand(-1, 1);
      const s = Math.sqrt(1 - u * u);
      f.ax = Math.cos(a) * s;
      f.ay = u;
      f.az = Math.sin(a) * s;
      f.w = look.rand(0, 6.28);
      f.spin = look.rand(-9, 9);
      f.wide = across * look.rand(0.6, 1);
      f.long = across * (kind === 'chip' || kind === 'glass' ? look.rand(1.2, 2.4) : look.rand(0.8, 1.4));
      return f;
    },
    update(dt) {
      let n = 0;
      for (const f of pool) {
        if (f.life <= 0) continue;
        f.t += dt;
        if (f.t >= f.life || f.burn * f.t > 1) {
          f.life = 0;
          continue;
        }
        const [pull, air, sway] = FALL[f.kind];
        const rests = f.y <= f.floor + 0.012;
        if (rests && f.vy <= 0) {
          if ((f.kind === 'chip' || f.kind === 'glass' || f.kind === 'salt') && f.vy < -1) {
            f.vy *= -0.3;
            f.vx *= 0.5;
            f.vz *= 0.5;
            f.y = f.floor + 0.014;
          } else {
            f.vx = 0;
            f.vy = 0;
            f.vz = 0;
            f.y = f.floor + 0.012;
            // lies down flat
            f.ax += (1 - f.ax) * Math.min(1, dt * 14);
            f.ay *= 1 - Math.min(1, dt * 14);
            f.az *= 1 - Math.min(1, dt * 14);
            const l = Math.hypot(f.ax, f.ay, f.az) || 1;
            f.ax /= l;
            f.ay /= l;
            f.az /= l;
            f.w += (Math.PI / 2 - f.w) * Math.min(1, dt * 14);
          }
        } else {
          const keep = Math.exp(-air * dt);
          f.vx = f.vx * keep + Math.sin(f.t * 3.1 + f.ax * 9) * sway * dt;
          f.vz = f.vz * keep + Math.cos(f.t * 2.7 + f.az * 9) * sway * dt;
          f.vy = f.vy * keep - (pull - f.lift) * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.z += f.vz * dt;
          f.w += f.spin * dt * Math.min(1, 0.25 + Math.hypot(f.vx, f.vy, f.vz) * 0.4);
        }
        place.setXYZW(n, f.x, f.y, f.z, f.w);
        axis.setXYZW(n, f.ax, f.ay, f.az, SHAPE[f.kind]);
        tint.setXYZW(n, f.color[0], f.color[1], f.color[2], f.glow);
        const left = f.life - f.t;
        size.setXYZW(
          n,
          f.wide,
          f.long,
          Math.min(1, left * 1.6, f.t * 20) * (f.kind === 'glass' ? 0.6 : 1),
          f.burn > 0 ? Math.max(0.001, f.burn * f.t) : 0,
        );
        n++;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      place.needsUpdate = true;
      axis.needsUpdate = true;
      tint.needsUpdate = true;
      size.needsUpdate = true;
    },
  };
}
