// The light that small things in the air are seen by: the torch, a shot, the altar. They are too many to be lit by three.
import * as THREE from 'three';
import type { Player } from '../../logic/types.ts';

export const AIR = {
  uTorch: { value: new THREE.Vector3() },
  uTorchDir: { value: new THREE.Vector3(0, 0, -1) },
  uTorchOn: { value: 0 },
  uFlash: { value: new THREE.Vector4() }, // where, and how strong
  uFlame: { value: new THREE.Vector4() },
  uTime: { value: 0 },
};
export const AIR_GLSL = `
uniform vec3 uTorch,uTorchDir;
uniform float uTorchOn,uTime;
uniform vec4 uFlash,uFlame;
vec3 airLight(vec3 p){
  vec3 d=p-uTorch;float l=length(d);
  float cone=smoothstep(.895,.965,dot(d/max(l,.01),uTorchDir));
  float f=length(p-uFlash.xyz),w=length(p-uFlame.xyz);
  return vec3(.03,.04,.06)
    +vec3(1.,.91,.77)*cone*uTorchOn*1.5*pow(max(1.-l/28.,0.),2.)*smoothstep(.15,.7,l)
    +vec3(1.,.78,.5)*uFlash.w*1.6/(1.+f*f*1.4)
    +vec3(1.,.75,.42)*uFlame.w/(1.+w*w*1.5);
}`;
export function torchFrom(p: Player): void {
  const c = Math.cos(p.pitch);
  const dir = AIR.uTorchDir.value.set(-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c);
  const high = 1.4 - p.crouch * 0.5;
  AIR.uTorch.value
    .set(p.x + Math.cos(p.yaw) * 0.18, p.y + high, p.z - Math.sin(p.yaw) * 0.18)
    .addScaledVector(dir, 0.4);
  AIR.uTorchOn.value = p.torch ? 1 : 0;
}
