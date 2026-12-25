// Wet ground that also carries every warning mark.
import * as THREE from 'three';
import { FIELD_HALF } from '../../data/field.ts';
import { BRIDGE, type MarchId, ROUTES } from '../../data/routes.ts';
import { lookRoll } from '../../logic/dice.ts';
import { groundY, onDeck } from '../../logic/terrain.ts';
import { NOISE_GLSL } from '../geo.ts';
import type { WorldUniforms } from './types.ts';

// The ground and the water are drawn after what stands on them, so the pixels hidden behind that cost nothing.
export const LAST = 1;

// The fine grain of the ground. Worked out at every pixel it is most of what the ground costs, and the ground is most of
// the picture; read from a texture, it looks the same but the specks lie elsewhere.
const GRAIN_WORKED_OUT = 'float grain(vec3 p){ return f3(p); } float ripple(vec3 p){ return n3(p); }';
const GRAIN_CELLS = 32; // the baked grain repeats after this many cells
const GRAIN_BAKED = `
uniform mediump sampler3D uGrain;
float g3(vec3 p){ vec3 i=floor(p),f=p-i; return texture(uGrain,(i+f*f*(3.-2.*f)+.5)/${GRAIN_CELLS}.).r; }
float grain(vec3 p){ return g3(p)*.55+g3(p*2.1+5.)*.3+g3(p*4.4+9.)*.15; }
float ripple(vec3 p){ return g3(p); }`;

function bakeGrain(): THREE.DataTexture3D {
  const values = new Uint8Array(GRAIN_CELLS ** 3).map(() => lookRoll() * 256);
  const texture = new THREE.DataTexture3D(values, GRAIN_CELLS, GRAIN_CELLS, GRAIN_CELLS);
  texture.format = THREE.RedFormat;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  Object.assign(texture, { wrapR: THREE.RepeatWrapping }); // (three's types take it for a boolean)
  return texture;
}

const GROUND_COLOR_REPLACEMENT = `
  float a1=f3(vW*vec3(.16,.1,.16));
  float a2=grain(vW*vec3(1.1,.4,1.1)+4.);
  float inland=smoothstep(-50.,-100.,vW.z);
  vec3 sand=mix(vec3(.052,.043,.031),vec3(.115,.095,.066),a2);
  vec3 mud=mix(vec3(.026,.021,.016),vec3(.07,.057,.043),a2);
  vec3 gc=mix(sand,mud,clamp(inland+(a1-.5)*1.5,0.,1.));
  gc=mix(gc,vec3(.085,.085,.082)*(.7+a2*.6),smoothstep(-205.,-216.,vW.z)*step(-450.,vW.z)*.85);
  float paved=step(vW.z,-1750.);
  vec2 row=vec2(vW.x*.9+step(1.,mod(vW.z*1.4,2.))*.5,vW.z*1.4);
  vec2 slab=abs(fract(row)-.5);
  float joint=smoothstep(.4,.49,max(slab.x,slab.y));
  float tone=.7+.5*h31(vec3(floor(row),3.));
  gc=mix(gc,vec3(.078,.076,.072)*(.6+a2*.5)*tone*mix(1.,.35,joint),paved);
  float wet=smoothstep(.5+paved*.09,.6+paved*.07,a1+(.5-a2)*.16)*(1.-smoothstep(.6,2.5,vW.y));
  wet=max(wet,smoothstep(-.35,-.9,vW.y));
  gc*=mix(1.,.5,wet);
  diffuseColor.rgb=gc;`;

const GROUND_ROUGHNESS_REPLACEMENT = 'float roughnessFactor=mix(.82+a2*.15,.13,wet);';

const GROUND_NORMAL_REPLACEMENT = `
  vec3 q=vW*vec3(1.7,1.7,1.7);
  float n0=grain(q);
  float nx=grain(q+vec3(.12,0,0));
  float nz=grain(q+vec3(0,0,.12));
  float rip=(ripple(vec3(vW.xz*5.,uT*5.))-.5)*.12*wet;
  vec3 bn=vec3((n0-nx)*3.2*(1.-wet)+rip,1.,(n0-nz)*3.2*(1.-wet)+rip);
  normal=normalize(normal+(viewMatrix*vec4(bn.x,0.,bn.z,0.)).xyz);`;

const GROUND_EMISSIVE_REPLACEMENT = `#include <emissivemap_fragment>
  for(int i=0;i<10;i++){
    vec4 z=uZ[i];
    if(z.z>0.){
      float d=length(vW.xz-z.xy)/z.z;
      if(d<1.03){
        float ring=smoothstep(.9,.97,d)*(1.-smoothstep(.99,1.03,d));
        float fill=step(d,z.w);
        float hatch=step(.5,fract((vW.x+vW.z)*.55));
        totalEmissiveRadiance+=vec3(1.5,.22,.05)*(ring*2.4+fill*(.22+.2*hatch)+.06);
      }
    }
  }
  if(uBP.x>0.){
    vec2 r=vW.xz-uB.xy;
    float al=dot(r,uB.zw);
    float ac=abs(dot(r,vec2(-uB.w,uB.z)));
    if(al>0.&&ac<uBP.y){
      float e=smoothstep(uBP.y*.86,uBP.y,ac);
      totalEmissiveRadiance+=vec3(2.,.16,.05)*(e*1.6+.12+.5*step(ac,uBP.y*uBP.z))*(.7+.3*sin(uT*30.));
    }
  }
  float hl=abs(vW.z-uHeld);
  if(abs(vW.x)<${FIELD_HALF}.){
    totalEmissiveRadiance+=vec3(.12,.5,.42)*smoothstep(.22,.0,hl)*step(.35,fract(vW.x*.25))*1.6;
  }`;

function addGroundPlane(
  scene: THREE.Scene,
  material: THREE.Material,
  width: number,
  height: number,
  segmentsX: number,
  segmentsZ: number,
  z: number,
): void {
  const geometry = new THREE.PlaneGeometry(width, height, segmentsX, segmentsZ);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, z);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const [px, pz] = [positions.getX(i), positions.getZ(i)];
    positions.setY(i, onDeck(px, pz) ? BRIDGE.waterY - 1.5 : groundY(px, pz)); // (the deck is built in bridge.ts)
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = LAST;
  scene.add(mesh);
}

function makeGroundMaterial(uniforms: WorldUniforms, baked: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0,
    envMapIntensity: 0.55,
  });
  const grain = baked ? { uGrain: { value: bakeGrain() } } : {};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uT: uniforms.time,
      uZ: uniforms.zones,
      uB: uniforms.beam,
      uBP: uniforms.beamP,
      uHeld: uniforms.held,
      ...grain,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vW;uniform float uT,uHeld;uniform vec4 uZ[10];uniform vec4 uB,uBP;' +
          NOISE_GLSL +
          (baked ? GRAIN_BAKED : GRAIN_WORKED_OUT),
      )
      .replace('#include <color_fragment>', GROUND_COLOR_REPLACEMENT)
      .replace('#include <roughnessmap_fragment>', GROUND_ROUGHNESS_REPLACEMENT)
      .replace('#include <normal_fragment_maps>', GROUND_NORMAL_REPLACEMENT)
      .replace('#include <emissivemap_fragment>', GROUND_EMISSIVE_REPLACEMENT);
  };
  return material;
}

export function makeGround(scene: THREE.Scene, uniforms: WorldUniforms, bakedNoise: boolean): void {
  const material = makeGroundMaterial(uniforms, bakedNoise);
  addGroundPlane(scene, material, 150, 310, 150, 310, -120);
  addGroundPlane(scene, material, 190, 170, 160, 144, -640);
  addGroundPlane(scene, material, 130, 190, 65, 95, -1040);
  const middle = (id: MarchId): number => (ROUTES[id].startZ + ROUTES[id].endZ) / 2;
  addGroundPlane(scene, material, 200, 330, 50, 110, middle('bridge'));
  for (const id of ['town', 'station', 'capital'] as const)
    addGroundPlane(scene, material, 150, 330, 50, 110, middle(id));
}
