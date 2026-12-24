// The sky dome and its storm clouds.
import * as THREE from 'three';
import { NOISE_GLSL } from '../geo.ts';
import type { WorldUniforms } from './types.ts';

const SKY_VERTEX_SHADER =
  'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

const SKY_FRAGMENT_SHADER = `
uniform float uT,uDawn,uFl,uSun;
uniform vec3 uFog;
varying vec3 vD;
${NOISE_GLSL}
void main() {
  vec3 d=normalize(vD);
  float h=max(d.y,0.);
  vec2 q=d.xz/(h+.16);
  float c=f3(vec3(q*.9+vec2(uT*.03,uT*.012),uT*.02));
  float c2=f3(vec3(q*2.4-vec2(uT*.05,0.),3.));
  vec3 hi=mix(vec3(.018,.026,.04),vec3(.12,.2,.34),uDawn);
  vec3 lo=uFog;
  vec3 s=mix(lo,hi,smoothstep(0.,.5,h));
  float cl=smoothstep(.38,.72,c*.75+c2*.35)*(1.-uDawn*.55);
  vec3 cc=mix(vec3(.035,.043,.055),vec3(.1,.115,.135),c2);
  cc=mix(cc,vec3(.95,.5,.24)*(.4+c2),uDawn*(1.-h)*.9);
  s=mix(s,cc,cl*smoothstep(.0,.12,h));
  s+=uFl*vec3(.55,.65,.85)*(cl*.7+.12);
  float sun=max(dot(d,normalize(vec3(.12,.085,-uSun))),0.);
  s+=uDawn*(vec3(1.4,.62,.2)*pow(sun,9.)*.42+vec3(3.,1.7,.8)*pow(sun,900.)*2.4);
  gl_FragColor=vec4(s,1.);
}`;

export function makeSky(
  scene: THREE.Scene,
  uniforms: WorldUniforms,
): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uT: uniforms.time,
      uDawn: uniforms.dawn,
      uSun: uniforms.sun,
      uFl: uniforms.flash,
      uFog: { value: new THREE.Color() },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), material);
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}
