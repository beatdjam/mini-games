// Rain follows the camera; the drops live entirely in the vertex shader.
import * as THREE from 'three';
import { lookRoll } from '../../logic/dice.ts';

export interface RainSystem {
  strength: { value: number };
  time: { value: number };
  center: { value: THREE.Vector3 };
}

export function createRain(scene: THREE.Scene, quality: number): RainSystem {
  const count = Math.floor(1500 * quality);
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.attributes.position = plane.attributes.position;
  geometry.attributes.uv = plane.attributes.uv;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) seeds[i] = lookRoll();
  geometry.setAttribute('iS', new THREE.InstancedBufferAttribute(seeds, 3));
  geometry.instanceCount = count;
  const time = { value: 0 };
  const center = { value: new THREE.Vector3() };
  const strength = { value: 1 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uT: time, uC: center, uK: strength },
    vertexShader: `
      attribute vec3 iS;
      uniform float uT;
      uniform vec3 uC;
      varying float vA;
      varying vec2 vU;
      void main(){
        vU=uv;
        vec3 b=vec3(46.,26.,46.);
        vec3 p=iS*b;
        p.y-=uT*(26.+iS.x*10.);
        p.x+=uT*5.;
        p=mod(p-uC,b)-b*.5+uC;
        vec4 h=modelViewMatrix*vec4(p,1.),t=modelViewMatrix*vec4(p+vec3(-.16,.95,0.),1.);
        vec4 m=mix(h,t,uv.y);
        m.x+=position.x*.018;
        // how near a drop looks depends on the lens too: a long one must not make a bar of it
        vA=smoothstep(1.5,6.,-m.z*1.88/projectionMatrix[1][1]);
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uK;
      varying float vA;
      varying vec2 vU;
      void main(){
        gl_FragColor=vec4(vec3(.34,.4,.46)*.42*vA*uK*sin(vU.y*3.14),1.);
      }
    `,
  });
  const rain = new THREE.Mesh(geometry, material);
  rain.frustumCulled = false;
  rain.renderOrder = 8;
  scene.add(rain);
  return { strength, time, center };
}
