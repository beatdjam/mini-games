// What the school is made of: standard materials with the soft light of `bake.ts` in them, dark corners, stains, the
// pale light through the south windows, and floors that mirror the windows. All of them share one set of values, and
// every corner of a surface knows its room (aRoom), so that a lamp is switched by one number in a small texture.
import * as THREE from 'three';
import type { School } from '../../data/school/types.ts';
import { LAMP_LIGHTS } from '../stage.ts';
import { floorOf, lampGrid, walledSides, warmth } from './plan.ts';
import type { Skin } from './textures.ts';

// the way the street light at the gate falls into the south rooms
export const STREET_WAY = new THREE.Vector3(-0.34, -0.46, -0.82).normalize();
const FACTS = 5; // numbers per room, in fours

export interface Shared {
  uRooms: { value: THREE.DataTexture };
  uRoomCount: { value: number };
  uFloor0: { value: THREE.Texture | null }; // contact shadows, dust and wear of each floor
  uFloor1: { value: THREE.Texture | null };
  uFloorArea: { value: THREE.Vector4 }; // x, z, 1 / width, 1 / depth
  uStreet: { value: THREE.Texture | null };
  uStreetView: { value: THREE.Matrix4 };
  uStreetWay: { value: THREE.Vector3 };
  uStreetColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uLampColor: { value: THREE.Color };
  uGrunge: { value: THREE.Texture };
}
export interface RoomFacts {
  shared: Shared;
  setLamp: (room: number, level: number) => void; // 0 dark .. 1 lit
}

export function createShared(school: School, grunge: Skin): RoomFacts {
  const count = school.rooms.length + 1; // the last one is beyond the grounds
  const data = new Float32Array(count * FACTS * 4);
  school.rooms.forEach((room, i) => {
    const y = floorOf(room.level);
    const windows = (at: number): [number, number] => {
      const list = school.walls.filter(
        w => w.window && w.level === room.level && w.z0 === at && w.z1 === at && w.x1 > room.x0 && w.x0 < room.x1,
      );
      const wide = list.filter(w => w.x1 - w.x0 > 3 && w.low === 0.9);
      return wide.length ? [Math.min(...wide.map(w => w.x0)), Math.max(...wide.map(w => w.x1))] : [0, 0];
    };
    const outside = room.z0 === 0 ? windows(0) : [0, 0];
    const south = room.z1 === 12 ? windows(12) : [0, 0];
    const grid = lampGrid(room);
    const facts = [
      [room.x0, room.z0, room.x1, room.z1],
      [y, room.high ? y + room.high : 99, 0, room.lamps ? 1 : 0],
      walledSides(school, room),
      [...outside, ...south],
      [grid.across, grid.deep, room.kind === 'gym' ? 1.2 : 0.42, warmth(room)],
    ];
    facts.forEach((four, row) => data.set(four, (row * count + i) * 4));
  });
  data.set([-200, -200, 200, 200], school.rooms.length * 4);
  data.set([0, 99, 0, 0], (count + school.rooms.length) * 4);
  const rooms = new THREE.DataTexture(data, count, FACTS, THREE.RGBAFormat, THREE.FloatType);
  rooms.needsUpdate = true;
  return {
    shared: {
      uRooms: { value: rooms },
      uRoomCount: { value: count },
      uFloor0: { value: null },
      uFloor1: { value: null },
      uFloorArea: { value: new THREE.Vector4() },
      uStreet: { value: null },
      uStreetView: { value: new THREE.Matrix4() },
      uStreetWay: { value: STREET_WAY },
      uStreetColor: { value: new THREE.Color(0.25, 0.33, 0.42) },
      uSkyColor: { value: new THREE.Color(0.13, 0.2, 0.355) },
      uLampColor: { value: new THREE.Color(0.83, 0.95, 0.9) },
      uGrunge: { value: grunge.map },
    },
    setLamp(room, level) {
      const at = (count + room) * 4 + 2;
      const next = room === school.rooms.length ? 0 : level;
      if (data[at] === next) return;
      data[at] = next;
      rooms.needsUpdate = true;
    },
  };
}

const VERTEX_HEAD = `
attribute vec2 aBake; attribute float aRoom; attribute vec3 aSurf;
uniform sampler2D uRooms; uniform float uRoomCount;
varying vec3 vW; varying vec3 vWN; varying vec2 vBake; varying vec4 vRect; varying vec4 vBand; varying vec4 vWalled;
varying vec4 vPanes; varying vec4 vGrid; varying vec3 vSurf; varying vec2 vGrain;
vec4 fact(float row){ return texture2D(uRooms,vec2((aRoom+.5)/uRoomCount,(row+.5)/${FACTS}.)); }
`;
const VERTEX_BODY = `
vW=(modelMatrix*vec4(position,1.)).xyz; vWN=mat3(modelMatrix)*normal; vBake=aBake;
vRect=fact(0.); vBand=fact(1.); vWalled=fact(2.); vPanes=fact(3.); vGrid=fact(4.); vSurf=aSurf; vGrain=uv;
`;
const FRAGMENT_HEAD = `
varying vec3 vW; varying vec3 vWN; varying vec2 vBake; varying vec4 vRect; varying vec4 vBand; varying vec4 vWalled;
varying vec4 vPanes; varying vec4 vGrid; varying vec3 vSurf; varying vec2 vGrain;
uniform sampler2D uFloor0,uFloor1,uStreet,uGrunge;
uniform vec4 uFloorArea; uniform mat4 uStreetView; uniform vec3 uStreetWay,uStreetColor,uSkyColor,uLampColor;
vec3 lampTint(){ return mix(uLampColor,vec3(1.,.72,.42),vGrid.w); }
float corners(vec3 p,vec3 n){
  vec4 d=max(vec4(p.x-vRect.x,p.z-vRect.y,vRect.z-p.x,vRect.w-p.z)-.08,0.);
  vec4 w=vWalled*(1.-abs(n.xzxz));
  vec4 k=1.-w*(.34*exp(-d*4.5)+.24*exp(-d*1.1));
  vec2 h=max(vec2(p.y-vBand.x,vBand.y-p.y),0.);
  vec2 v=1.-(1.-abs(n.y))*(.4*exp(-h*5.)+.2*exp(-h*1.4));
  return k.x*k.y*k.z*k.w*v.x*v.y;
}
float streetSeen(vec3 p,vec3 n){
  vec3 c=(uStreetView*vec4(p+n*.05,1.)).xyz*.5+.5;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.) return 0.;
  vec2 px=1./vec2(textureSize(uStreet,0));
  // four samples around a corner of the texels, weighed by how near they are
  vec2 g=c.xy/px-.5, f=fract(g), o=(floor(g)+.5)*px;
  vec4 lit=step(vec4(c.z-.0012),vec4(
    unpackRGBAToDepth(texture2D(uStreet,o)), unpackRGBAToDepth(texture2D(uStreet,o+vec2(px.x,0.))),
    unpackRGBAToDepth(texture2D(uStreet,o+vec2(0.,px.y))), unpackRGBAToDepth(texture2D(uStreet,o+px))));
  return mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
}
// what polished things reflect: a dark room with a pale window on its north side
vec3 around(vec3 r,float rough){
  vec2 w=abs(r.xy/max(-r.z,.01)-vec2(0.,.35))-vec2(1.1,.32);
  float soft=.06+rough*1.6;
  float pane=(1.-smoothstep(-soft,soft,max(w.x,w.y)))*step(r.z,0.)*mix(1.,.35,rough);
  return mix(vec3(.012,.016,.024),vec3(.03,.045,.075),smoothstep(-.3,.8,r.y))+uSkyColor*2.2*pane;
}
// a row of windows, one in every four metres, seen in a floor that is not quite smooth
float panes(vec2 at,vec2 range,float y0,float soft){
  float b=mod(at.x+28.,4.);
  float x=smoothstep(.3-soft,.3+soft,b)*(1.-smoothstep(3.7-soft,3.7+soft,b));
  float bar=mix(1.,.72,(1.-smoothstep(.0,.05+soft,abs(mod(b-.3,.85)-.0)))*step(soft,.3));
  float y=smoothstep(y0+.9-soft,y0+.9+soft,at.y)*(1.-smoothstep(y0+2.4-soft,y0+2.4+soft,at.y));
  return x*y*bar*step(range.x-.5,at.x)*step(at.x,range.y+.5);
}
vec3 mirrored(vec3 p,vec3 r,float rough){
  vec3 sum=vec3(0.);
  if(vPanes.y>vPanes.x&&r.z<-.02){ float t=(p.z-vRect.y)/-r.z; vec3 h=p+r*t; sum+=uSkyColor*3.*panes(h.xy,vPanes.xy,vBand.x,.04+t*rough); }
  if(vPanes.w>vPanes.z&&r.z>.02){ float t=(vRect.w-p.z)/r.z; vec3 h=p+r*t; sum+=uSkyColor*1.7*panes(h.xy,vPanes.zw,vBand.x,.04+t*rough); }
  if(vBand.z>.01&&vBand.w>.5&&r.y>.05){
    float t=(vBand.y-vGrid.z-p.y)/r.y; vec2 h=p.xz+r.xz*t; vec2 size=vRect.zw-vRect.xy;
    vec2 c=(fract((h-vRect.xy)/size*vGrid.xy)-.5)*size/vGrid.xy;
    vec2 e=vec2(.62,.1), s=vec2(.05+t*rough*1.4);
    vec2 k=smoothstep(e+s,max(e-s,vec2(0.)),abs(c)); k*=vec2(1.,min(1.,.12/s.y+.15));
    vec2 in2=step(vRect.xy,h)*step(h,vRect.zw);
    sum+=lampTint()*4.*vBand.z*k.x*k.y*in2.x*in2.y;
  }
  return sum;
}
`;
const beginLights = THREE.ShaderChunk.lights_fragment_begin
  // (a face that looks away from the moon needs no look at its shadows)
  .replace(
    'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );',
    'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight ); directLight.visible = dot( geometry.normal, directLight.direction ) > 0.;',
  )
  .replace(
    // (the point lights come first in the chunk: the lamps are baked into these surfaces, the rest of them shine)
    'RE_Direct( directLight, geometry, material, reflectedLight );',
    `#if UNROLLED_LOOP_INDEX >= ${LAMP_LIGHTS}
  RE_Direct( directLight, geometry, material, reflectedLight );
  #endif`,
  );
const lighting = (floor: boolean, mirror: boolean, paint: boolean): string => `
${beginLights}
vec3 wn=normalize(vWN);
float dark=corners(vW,wn)*contact;
irradiance*=dark;
irradiance+=PI*dark*(uSkyColor*vBake.x+lampTint()*vBake.y*vBand.z);
float street=dot(wn,-uStreetWay);
if(street>0.&&vW.z>3.8){
  directLight.color=uStreetColor*streetSeen(vW,wn);
  directLight.direction=(viewMatrix*vec4(-uStreetWay,0.)).xyz;
  directLight.visible=true;
  RE_Direct(directLight,geometry,material,reflectedLight);
}
reflectedLight.directDiffuse*=mix(1.,dark,.55);
${paint ? 'radiance+=around(inverseTransformDirection(reflect(-geometry.viewDir,normal),viewMatrix),roughnessFactor)*dark*(.35+vBake.x*2.);' : ''}
${
  floor && mirror
    ? `if(wn.y>.9){
  vec3 to=normalize(vW-cameraPosition);
  vec3 bumped=inverseTransformDirection(normal,viewMatrix);
  vec3 r=reflect(to,normalize(mix(wn,bumped,.3)));
  float f=.045+.955*pow(1.-clamp(-to.y,0.,1.),5.);
  reflectedLight.directSpecular+=mirrored(vW,r,.02+roughnessFactor*.16)*f*shine*contact;
}`
    : ''
}
`;

export type Use = 'paint' | 'skin';
export interface SurfaceOptions {
  use: Use;
  skin?: Skin;
  floor?: boolean; // knows the contact shadows, and mirrors
  mirror?: boolean;
  rough?: number;
  bump?: number;
}
// Every surface of the building. `paint` takes its finish from the corners (aSurf), `skin` from a texture.
export function createSurface(shared: Shared, o: SurfaceOptions): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: o.rough ?? 0.85,
    metalness: 0,
    map: o.skin?.map ?? null,
    normalMap: o.skin?.normal ?? null,
    envMapIntensity: 0.5,
  });
  if (o.skin?.normal) material.normalScale.setScalar(o.bump ?? 1);
  const floor = !!o.floor;
  const paint = o.use === 'paint';
  const lights = lighting(floor, !!o.mirror, paint);
  material.customProgramCacheKey = () => `school ${o.use} ${floor} ${!!o.mirror}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <packing>', `#include <packing>${FRAGMENT_HEAD}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float contact=1.; float shine=1.;
${
  paint
    ? `vec4 stain=texture2D(uGrunge,vGrain*.77); float line=texture2D(uGrunge,vGrain.yx*vec2(.9,.77)).g;
diffuseColor.rgb*=.72+.5*stain.r;
diffuseColor.rgb*=mix(1.,.62+.72*line,vSurf.z);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45+vec3(.05),stain.b*.5);`
    : `float large=texture2D(uGrunge,(vW.xz+vW.y*vec2(.7,.3))*.11).r; diffuseColor.rgb*=.78+.42*large;`
}
${
  floor
    ? `if(vWN.y>.9){
  vec2 at=(vW.xz-uFloorArea.xy)*uFloorArea.zw;
  vec4 trod=vBand.x>1.?texture2D(uFloor1,at):texture2D(uFloor0,at);
  contact=trod.r;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.15,.135),trod.g*.6);
  shine=trod.b*(1.-trod.g*.8);
}`
    : ''
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        paint
          ? 'float roughnessFactor=clamp(vSurf.x+(stain.r-.5)*.3+stain.b*.2,.06,1.);'
          : `float roughnessFactor=roughness;${floor ? 'if(vWN.y>.9) roughnessFactor=mix(.92,roughness,shine);' : ''}`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        paint ? 'float metalnessFactor=vSurf.y*(1.-stain.b*.6);' : 'float metalnessFactor=0.;',
      )
      // (a face seen from its edge has no direction for its bumps)
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif(!(dot(normal,normal)>.5)) normal=normalize(vNormal);',
      )
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_maps>', '')
      .replace(
        '#include <fog_fragment>',
        '#include <fog_fragment>\nif(isnan(gl_FragColor.r+gl_FragColor.g+gl_FragColor.b)) gl_FragColor.rgb=vec3(0.);',
      );
  };
  return material;
}

// The same paint for things that are put down later or move: lit by the lights of the scene only.
export function createLoosePaint(shared: Shared, o: { glow?: number } = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    envMapIntensity: 0.6,
  });
  const glow = (o.glow ?? 0).toFixed(3);
  material.customProgramCacheKey = () => `loose ${glow}`;
  material.onBeforeCompile = shader => {
    shader.uniforms.uGrunge = shared.uGrunge;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf; varying vec2 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=aSurf; vGrain=uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vSurf; varying vec2 vGrain; uniform sampler2D uGrunge;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec4 stain=texture2D(uGrunge,vGrain*.77); float line=texture2D(uGrunge,vGrain.yx*vec2(.9,.77)).g;
diffuseColor.rgb*=(.78+.4*stain.r)*mix(1.,.62+.72*line,vSurf.z);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vSurf.x+(stain.r-.5)*.25,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.y;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vColor*${glow};`);
  };
  return material;
}
