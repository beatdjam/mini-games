// Dust in the air, seen where light crosses it. The grains fill a box that goes along with the camera; nothing is worked
// out on this side.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './air.ts';
import { look } from '../haunt/look.ts';

const GRAINS = 700;
const BOX = 7; // m
export function createDust(fog: THREE.FogExp2 | null): THREE.Points {
  const at = new Float32Array(GRAINS * 3).map(() => look.rand(0, BOX));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...AIR, uFog: { value: fog?.density ?? 0 } },
      vertexShader: `
        varying vec3 vC;uniform float uFog;
        ${AIR_GLSL}
        void main(){
          vec3 p=position+vec3(sin(uTime*.21+position.y*3.),-uTime*.05+sin(uTime*.3+position.x*2.)*.3,cos(uTime*.17+position.x*3.))*.4;
          vec3 base=cameraPosition-${(BOX / 2).toFixed(1)};
          p=base+mod(p-base,${BOX.toFixed(1)});
          vec4 m=viewMatrix*vec4(p,1.);
          float far=-m.z;
          float size=fract(position.x*91.)*.6+.4;
          vC=max(airLight(p)-vec3(.02,.026,.04),0.)*size*.34*smoothstep(.3,1.2,far)*smoothstep(${(BOX / 2).toFixed(1)}*1.4,2.,far);
          gl_PointSize=clamp(size*9./max(far,.2),1.,7.);
          gl_Position=projectionMatrix*m;
        }`,
      fragmentShader: `
        varying vec3 vC;
        void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*max(0.,1.-r)*max(0.,1.-r),1.);}`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}
