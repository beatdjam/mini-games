// The heroine's one material: cloth with soft folds, a face that can close its eyes, the colour of the loaded rounds,
// the lamps, and a thin cold light along the outline so she stays readable in the dark.
import * as THREE from 'three';
import { CHARM_GLOW, GEAR, NIGHT_RIM } from './palette.ts';

export interface HeroineMaterial {
  material: THREE.MeshStandardMaterial;
  ammo: THREE.Color; // of the magazine
  setBlink: (shut: boolean) => void;
  setTorch: (on: number) => void; // the lens, 0..1
  setCharm: (glow: number) => void; // the paper she holds up, 0..1
}

const linear = (hex: string): THREE.Color => new THREE.Color(hex).convertSRGBToLinear();
const RIM = 0.42; // how bright the outline is

const PARS = `
varying vec3 vRest; varying vec3 vLook;
uniform vec3 uAmmo; uniform vec3 uRim; uniform vec3 uGlow; uniform vec3 uLens;
uniform float uTorch; uniform float uCharm; uniform float uBlink;
float hh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float hn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
bool isKind(float k){return abs(vLook.z-k)<.5;}
// the hair on the head is combed towards the tie, the loose hair falls
float strandAt(){
  float w=isKind(5.)?atan(vRest.x,vRest.y-1.562)*34.:vRest.x*520.+vRest.z*260.;
  float l=isKind(5.)?vRest.z*14.:vRest.y*7.;
  return hn(vec3(w,l,3.))*.65+hn(vec3(w*2.7,l*1.6,9.))*.35;
}`;

const FOLDS = `
if(isKind(1.)){
  vec3 q=vRest*vec3(26.,11.,26.);
  float h=(hn(q+hn(q*.5)*2.)*.7+hn(q*2.3)*.3)*.0065;
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
  vec3 row1=cross(py,normal),row2=cross(normal,px);
  float det=dot(px,row1);
  vec3 g=sign(det)*(dFdx(h)*row1+dFdy(h)*row2);
  normal=normalize(abs(det)*normal-g);
}
if(isKind(5.)||isKind(7.)) normal=normalize(normal+(viewMatrix*vec4(0.,1.,0.,0.)).xyz*(strandAt()-.5)*.7);`;

export function createMaterial(map: THREE.Texture): HeroineMaterial {
  const uniforms = {
    uAmmo: { value: linear(GEAR.brass) },
    uRim: { value: linear(NIGHT_RIM).multiplyScalar(RIM) },
    uGlow: { value: linear(CHARM_GLOW) },
    uLens: { value: linear(GEAR.lens).multiplyScalar(5) },
    uTorch: { value: 0 },
    uCharm: { value: 0 },
    uBlink: { value: 0 },
  };
  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    side: THREE.DoubleSide,
    skinning: true,
  });
  material.shadowSide = THREE.DoubleSide;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 look; uniform float uBlink; varying vec3 vRest; varying vec3 vLook;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRest=position; vLook=look; if(abs(look.z-2.)<.5) vUv.x+=uBlink*.5;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if(isKind(3.)) diffuseColor.rgb=uAmmo;
        if(isKind(5.)||isKind(7.)) diffuseColor.rgb*=.55+.9*strandAt();
        if(isKind(1.)) diffuseColor.rgb*=.9+.2*hn(vRest*vec3(9.,4.,9.));`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vLook.y;')
      .replace('#include <normal_fragment_maps>', FOLDS)
      .replace(
        '#include <emissivemap_fragment>',
        `if(isKind(4.)) totalEmissiveRadiance+=uLens*uTorch;
        if(isKind(6.)) totalEmissiveRadiance+=(diffuseColor.rgb*.5+uGlow*(1.-diffuseColor.g)*1.6)*uCharm;
        {
          vec3 upWay=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
          float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.4);
          totalEmissiveRadiance+=uRim*edge*(.62+.38*dot(normal,upWay))*(.22+diffuseColor.rgb*.8)*(isKind(2.)?.3:1.);
        }`,
      );
  };
  return {
    material,
    ammo: uniforms.uAmmo.value,
    setBlink: shut => (uniforms.uBlink.value = shut ? 1 : 0),
    setTorch: on => (uniforms.uTorch.value = on),
    setCharm: glow => (uniforms.uCharm.value = glow),
  };
}
