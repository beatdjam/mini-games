// The surface of everything that haunts: cloth, skin, soot and paper from one shader, with the ways they come and go.
import * as THREE from 'three';
import type { CrowdMaterials } from './rig.ts';

export const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.55+n3(p*2.1+5.)*.3+n3(p*4.4+9.)*.15;}`;

export interface SkinLook {
  relief: number; // depth of the small bumps
  grain: number; // how many per metre
  rim: [number, number, number]; // a faint edge, so that the outline is there without the torch
  edge: [number, number, number]; // the light on the edge of what burns away
  inner: [number, number, number]; // the colour of the inner light
  back: [number, number, number]; // what light looks like after coming through thin parts
  tall: number; // m, for what goes from the head or the feet
  sheet?: boolean; // both sides are seen
  body?: string; // more GLSL: may change `diffuseColor`, `lit` (inner light) and may discard
  seam?: string; // GLSL: above 0 where the figure splits open, as `vOpen` grows; `lens` draws a slit
  sway?: string; // GLSL that may move `transformed` in the model before the bones
}
interface Clock {
  value: number;
}
export const clock: Clock = { value: 0 };

const RIG = `
attribute vec4 aBone,aBy;
attribute float aRow;
uniform sampler2D uBones;
uniform vec3 uSize; // width, height, bones
vec4 cell(float x){return texture2D(uBones,vec2((x+.5)/uSize.x,(aRow+.5)/uSize.y));}
mat4 boneAt(float b){vec4 row0=cell(b*3.),row1=cell(b*3.+1.),row2=cell(b*3.+2.);
return mat4(row0.x,row1.x,row2.x,0.,row0.y,row1.y,row2.y,0.,row0.z,row1.z,row2.z,0.,row0.w,row1.w,row2.w,1.);}
mat4 bones(){return boneAt(aBone.x)*aBy.x+boneAt(aBone.y)*aBy.y+boneAt(aBone.z)*aBy.z+boneAt(aBone.w)*aBy.w;}`;
const SHARED_VERTEX = `
varying vec3 vRest;
varying vec4 vGuise,vMore;
varying float vOpen;
uniform float uTime;`;
const FADE = `
uniform float uTall,uTime;
varying vec3 vRest;
varying vec4 vGuise,vMore;
${NOISE}
// above 0 the clay is still there; near 0 is the burning edge
float whole(){
  float up=clamp(vRest.y/uTall,0.,1.);
  float order=vMore.w>0.?1.-up:up;
  float n=f3(vRest*vec3(9.,6.,9.)+vMore.y*7.)*.75+n3(vRest*38.)*.25;
  return order*.62+n*.55+.12-vGuise.x*1.42;
}`;

export function skin(look: SkinLook) {
  return (texture: THREE.DataTexture, width: number, height: number, bones: number): CrowdMaterials => {
    const uniforms = {
      uBones: { value: texture },
      uSize: { value: new THREE.Vector3(width, height, bones) },
      uTall: { value: look.tall },
      uTime: clock,
      uRim: { value: new THREE.Vector3(...look.rim) },
      uEdge: { value: new THREE.Vector3(...look.edge) },
      uInner: { value: new THREE.Vector3(...look.inner) },
      uBack: { value: new THREE.Vector3(...look.back) },
      uRelief: { value: new THREE.Vector2(look.relief, look.grain) },
    };
    const side = look.sheet ? THREE.DoubleSide : THREE.FrontSide;
    const main = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, side });
    const key = `${look.body ?? ''}|${look.sway ?? ''}|${look.seam ?? ''}|${look.sheet ? 2 : 1}`;
    main.customProgramCacheKey = () => `skin ${key}`;
    const place = `
      vRest=position;
      vGuise=cell(uSize.z*3.);
      vMore=cell(uSize.z*3.+1.);
      vOpen=cell(uSize.z*3.+2.).x;
      vec3 transformed=vec3(position);
      ${look.sway ?? ''}
      transformed=(bones()*vec4(transformed,1.)).xyz;`;
    main.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${RIG}${SHARED_VERTEX}\nattribute vec4 aLook;varying vec4 vLook;`,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(mat3(bones())*normal);\nvLook=aLook;')
        .replace('#include <begin_vertex>', place);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec4 vLook;
          uniform vec3 uRim,uEdge,uInner,uBack;
          uniform vec2 uRelief;
          varying float vOpen;
          ${FADE}
          // a slit about c, r wide and tall when it is fully open, with a torn edge
          float lens(vec2 p,vec2 c,vec2 r){
            float k=1.-pow((p.y-c.y)/r.y,2.);
            float torn=(n3(vec3(p*vec2(12.,34.),2.))-.5)*.3;
            return k<=0.||vOpen<.01?-1.:1.+torn-abs(p.x-c.x)/(r.x*vOpen*k+.0001);
          }`,
        )
        .replace(
          '#include <lights_physical_pars_fragment>',
          `#include <lights_physical_pars_fragment>
          void RE_Direct_Thin(const in IncidentLight directLight,const in GeometricContext geometry,
            const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
            RE_Direct_Physical(directLight,geometry,material,reflectedLight);
            reflectedLight.directDiffuse+=directLight.color*uBack*vLook.z*
              saturate(.25-dot(geometry.normal,directLight.direction))*.8;
          }
          #undef RE_Direct
          #define RE_Direct RE_Direct_Thin`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float left=whole();
          if(left<0.)discard;
          float lit=vLook.w*vMore.x;
          float dirt=f3(vRest*5.+vMore.y*3.);
          float fine=n3(vRest*uRelief.y);
          diffuseColor.rgb*=mix(.62,1.28,dirt)*mix(.86,1.1,fine);
          ${look.body ?? ''}
          float split=${look.seam ?? '-1.'};
          float inside=smoothstep(0.,.12,split);
          float torn=smoothstep(-.4,0.,split)*(1.-inside);
          diffuseColor.rgb*=1.-max(torn,inside)*.9;
          // paper: pasted sheets that spread over the figure until nothing else is left
          vec3 pp=vRest*vec3(9.,6.,9.); pp.xz=mat2(.8,.6,-.6,.8)*pp.xz;
          float sheet=h31(floor(pp)+3.);
          vec3 pf=abs(fract(pp)-.5);
          float crease=smoothstep(.5,.44,max(pf.x,max(pf.y,pf.z)));
          float white=smoothstep(0.,.02,vGuise.z*1.12-.06-sheet*.55-f3(vRest*4.)*.5);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.76,.7)*mix(.55,1.,crease)*mix(.8,1.05,sheet),white);
          lit*=1.-white;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(mix(vLook.x,.9,white)+(fine-.5)*.22,.12,1.);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `{
            // small relief from the noise itself: threads for cloth, pores and folds for skin
            float weave=sin(vRest.y*820.)*.25+sin((vRest.x+vRest.z)*820.)*.25;
            float near=smoothstep(7.,1.5,vViewPosition.z);
            float cloth=clamp(vLook.y,0.,1.),comb=max(vLook.y-1.,0.);
            float h=(fine*.7+n3(vRest*uRelief.y*2.7)*.3+weave*cloth*near)*uRelief.x*(1.-comb)+f3(vRest*vec3(16.,5.,16.))*uRelief.x*3.*cloth;
            h+=comb*(n3(vRest*vec3(260.,5.,260.))+n3(vRest*vec3(90.,3.,90.)))*.0016;
            h=mix(h,crease*.0012,white);
            vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
            vec3 row1=cross(dy,normal),row2=cross(normal,dx);
            float det=dot(dx,row1);
            vec3 g=sign(det)*(dFdx(h)*row1+dFdy(h)*row2);
            normal=normalize(abs(det)*normal-g);
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `{
            float facing=abs(dot(normalize(vViewPosition),normal));
            totalEmissiveRadiance+=uRim*pow(1.-facing,3.)*(1.-white*.5)*(.6+.4*dirt);
            totalEmissiveRadiance+=uInner*lit*(1.-inside);
            // leaves of white paper, one behind the other, lit from deep inside
            float leaf=.5+.5*sin(vRest.y*130.+n3(vRest*14.)*9.);
            totalEmissiveRadiance+=vec3(1.75,1.62,1.36)*inside*(.4+.6*leaf)*(.5+.5*clamp(split,0.,1.))*(1.-white);
            totalEmissiveRadiance+=vec3(1.,.93,.82)*vGuise.y*(.06+.94*pow(1.-facing,1.6));
            float edge=smoothstep(.09,0.,left)*step(.001,vGuise.x);
            diffuseColor.rgb*=1.-edge*.9*(1.-white);
            totalEmissiveRadiance+=uEdge*vGuise.w*pow(edge,2.5)*(.5+fine);
          }`,
        );
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
    depth.customProgramCacheKey = () => `depth ${key}`;
    depth.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 aLook;\n${RIG}${SHARED_VERTEX}`)
        .replace('#include <begin_vertex>', place);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FADE}`)
        .replace('#include <map_fragment>', 'if(whole()<0.)discard;');
    };
    return { main, depth };
  };
}
// The one who is left: light more than body. Edges and folds show, the feet do not.
export function ghost(tall: number) {
  return (texture: THREE.DataTexture, width: number, height: number, bones: number): CrowdMaterials => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uBones: { value: texture },
        uSize: { value: new THREE.Vector3(width, height, bones) },
        uTall: { value: tall },
        uTime: clock,
      },
      vertexShader: `${RIG}
        attribute vec3 color;
        varying vec3 vRest,vN,vAt,vTint;
        varying vec4 vGuise,vMore;
        void main(){
          vRest=position;vGuise=cell(uSize.z*3.);vMore=cell(uSize.z*3.+1.);vTint=color;
          mat4 b=bones();
          vec4 at=viewMatrix*b*vec4(position,1.);
          vAt=at.xyz;
          vN=mat3(viewMatrix)*mat3(b)*normal;
          gl_Position=projectionMatrix*at;
        }`,
      fragmentShader: `
        uniform float uTall,uTime;
        varying vec3 vRest,vN,vAt,vTint;
        varying vec4 vGuise,vMore;
        ${NOISE}
        void main(){
          vec3 n=normalize(vN);
          float facing=abs(dot(n,normalize(vAt)));
          float edge=pow(1.-facing,1.7);
          float top=.45+.55*max(n.y,0.);
          float drift=f3(vRest*vec3(6.,3.,6.)+vec3(0.,-uTime*.22,0.));
          float feet=smoothstep(.05,.62,vRest.y+drift*.3-.15);
          float going=smoothstep(0.,.3,drift*.7+.3-vGuise.x*1.15+(1.-vRest.y/uTall)*.12*vGuise.x);
          float tone=dot(vTint,vec3(.33));
          vec3 c=mix(vec3(.5,.62,.8),vec3(1.,.93,.8),clamp(tone*1.6,0.,1.))*(tone*.75*top+edge*.75+.05);
          c+=vec3(1.4,.62,.2)*vMore.x*exp(-length(vRest.xy-vec2(.26,.95))*5.);
          float a=feet*going*(1.-vGuise.x)*(.42+edge*.5);
          if(a<.004)discard;
          gl_FragColor=vec4(c,a);
        }`,
    });
    material.name = 'ghost';
    // the crowd is typed for lit materials; this one has the same life and no more is asked of it
    return { main: material as unknown as THREE.MeshStandardMaterial, depth: material };
  };
}
