// The renderer, the lights, and the last pass over the picture. The engine's shared renderer (render/render.ts) has no
// post-processing and no shadow maps, so this game has its own.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { lerp } from '../logic/math.ts';
import type { Feel } from './feel.ts';

export interface Lights {
  sky: THREE.HemisphereLight;
  key: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
}
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  fog: THREE.FogExp2;
  lights: Lights;
  setExposure: (exposure: number, dawn: number) => void;
  render: (feel: Feel, t: number, dt: number) => void;
  watchLoad: (frameSec: number) => void; // drops the resolution when the frames come too slowly
}

const PIXEL_RATIO_MAX = 1.5;
const WIDTH_MAX = 2400; // never draws more pixels across than this
const SLOW_FRAME = 0.0215; // s
const RES_STEP = 0.85;
const RES_MIN = 0.5;

function createLights(scene: THREE.Scene): Lights {
  const sky = new THREE.HemisphereLight(0x5d7488, 0x2a2219, 0.75);
  const key = new THREE.DirectionalLight(0x9db8d4, 1.5);
  const fill = new THREE.DirectionalLight(0x6d86a0, 0.45);
  scene.add(sky, key, key.target, fill, fill.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  Object.assign(key.shadow.camera, { left: -34, right: 34, top: 44, bottom: -26, near: 1, far: 190 });
  return { sky, key, fill };
}
// What the steel reflects: a dark sky, a fire low on the left, a cold light ahead.
function environment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 d;
void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 d;
void main(){
  vec3 n=normalize(d);
  vec3 up=mix(vec3(.2,.26,.32),vec3(.06,.08,.12),smoothstep(0.,.7,n.y));
  vec3 c=mix(vec3(.05,.045,.04),up,smoothstep(-.12,.06,n.y));
  c+=vec3(1.6,.75,.3)*pow(max(dot(n,normalize(vec3(-.8,.12,-.5))),0.),14.);
  c+=vec3(1.,1.3,1.6)*pow(max(dot(n,normalize(vec3(.4,.5,-.8))),0.),9.);
  gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
}`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), material));
  return new THREE.PMREMGenerator(renderer).fromScene(scene).texture;
}
// The last pass: colours split and blur with speed, film tone, dark corners, and the red and orange edges.
const finalPass = (): ShaderPass =>
  new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      t: { value: 0 },
      hurt: { value: 0 },
      rush: { value: 0 },
      dawn: { value: 0 },
      crit: { value: 0 },
      aspect: { value: 1 },
      exposure: { value: 1.35 },
    },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse;
uniform float t,hurt,rush,dawn,crit,aspect,exposure;
varying vec2 v;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 c=v-.5;
  float r=length(c*vec2(1.,.82));
  vec2 split=c*r*(.004+rush*.014);
  vec3 k=vec3(texture2D(tDiffuse,v+split).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-split).b);
  if(rush>.02){
    vec3 sum=vec3(0.);
    float jitter=hash(v*900.+t);
    for(int i=0;i<12;i++) sum+=min(texture2D(tDiffuse,v-c*(float(i)+jitter)*.0062*rush).rgb,vec3(3.));
    k=mix(k,sum/12.,smoothstep(.1,.34,r));
  }
  k*=exposure;
  float grey=dot(k,vec3(.25,.6,.15));
  k=mix(vec3(grey),k,1.08);
  k*=mix(vec3(.94,1.,1.08),vec3(1.1,1.,.88),dawn);
  k=pow(film(k),vec3(1./2.2));
  k=mix(k,k*k*(3.-2.*k),.32);
  k*=1.-smoothstep(.36,.86,r)*.62;
  k+=vec3(.75,.06,.0)*hurt*smoothstep(.22,.72,r);
  k+=vec3(.5,.22,.05)*crit*smoothstep(.3,.75,r)*(.6+.4*sin(t*40.));
  k+=(hash(v*vec2(aspect,1.)*700.+t)-.5)*.035;
  gl_FragColor=vec4(k,1.);
}`,
  });

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x05070a);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.3, 900);
  const fog = new THREE.FogExp2(0x1a242c, 0.0095);
  scene.fog = fog;
  scene.environment = environment(renderer);
  const lights = createLights(scene);

  const Target = renderer.capabilities.isWebGL2 ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget;
  const target = new Target(4, 4, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const composer = new EffectComposer(renderer, target);
  const last = finalPass();
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.62, 0.55, 0.95));
  composer.addPass(last);

  let resolution = 1;
  let load = 0; // 0..1, how often the frames come late
  function resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, PIXEL_RATIO_MAX, WIDTH_MAX / innerWidth) * resolution;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    last.uniforms.aspect.value = camera.aspect;
  }
  addEventListener('resize', resize);
  resize();

  return {
    scene,
    camera,
    fog,
    lights,
    setExposure(exposure, dawn) {
      last.uniforms.exposure.value = exposure;
      last.uniforms.dawn.value = dawn;
    },
    render(feel, t, dt) {
      last.uniforms.t.value = t % 10;
      last.uniforms.hurt.value = feel.hurt;
      last.uniforms.rush.value = feel.rush;
      last.uniforms.crit.value = feel.crit;
      composer.render(dt);
    },
    watchLoad(frameSec) {
      load = lerp(load, frameSec > SLOW_FRAME ? 1 : 0, 0.02);
      if (load <= 0.6 || resolution <= RES_MIN) return;
      resolution *= RES_STEP;
      load = 0;
      resize();
    },
  };
}
