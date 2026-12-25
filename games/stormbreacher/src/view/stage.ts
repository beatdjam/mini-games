// The renderer, the lights, and the last pass over the picture. The engine's shared renderer (render/render.ts) has no
// post-processing and no shadow maps, so this game has its own.
import * as THREE from 'three';
import { createBloom } from './bloom.ts';
import type { Feel } from './feel.ts';
import type { Quality } from './quality.ts';
import { createResolution } from './resolution.ts';
import { createScreenPass } from './screenPass.ts';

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
  prepare: () => void; // builds every shader now, so that no new thing on screen holds up a frame
  render: (feel: Feel, t: number) => void;
  watchLoad: (frameSec: number) => void; // drops the resolution when the frames come too slowly
}

const PIXEL_RATIO_MAX = 1.5;
const WIDTH_MAX = 2400; // never draws more pixels across than this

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
const finalMaterial = (picture: THREE.Texture, glow: THREE.Texture): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: picture },
      tGlow: { value: glow },
      t: { value: 0 },
      hurt: { value: 0 },
      rush: { value: 0 },
      dawn: { value: 0 },
      crit: { value: 0 },
      aspect: { value: 1 },
      exposure: { value: 1.35 },
    },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse,tGlow;
uniform float t,hurt,rush,dawn,crit,aspect,exposure;
varying vec2 v;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 seen(vec2 p){ return texture2D(tDiffuse,p).rgb+texture2D(tGlow,p).rgb; }
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 c=v-.5;
  float r=length(c*vec2(1.,.82));
  vec2 split=c*r*(.004+rush*.014);
  vec3 k=vec3(seen(v+split).r,seen(v).g,seen(v-split).b);
  if(rush>.02){
    vec3 sum=vec3(0.);
    float jitter=hash(v*900.+t);
    for(int i=0;i<12;i++) sum+=min(seen(v-c*(float(i)+jitter)*.0062*rush),vec3(3.));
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

// The lights of explosions are always there, most of them dark or out of reach. three works each one out at every pixel
// all the same; this leaves out those that would add nothing.
function skipDarkLights(): void {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const shine = 'RE_Direct( directLight, geometry, material, reflectedLight );';
  if (!chunk.includes(`if ( directLight.visible ) ${shine}`))
    THREE.ShaderChunk.lights_fragment_begin = chunk.replace(shine, `if ( directLight.visible ) ${shine}`); // (points come first)
}
// The picture before the last pass, antialiased.
function createTarget(renderer: THREE.WebGLRenderer, samples: number): THREE.WebGLRenderTarget {
  const Target = renderer.capabilities.isWebGL2 ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget;
  const target = new Target(4, 4, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  if (target instanceof THREE.WebGLMultisampleRenderTarget) target.samples = samples;
  return target;
}
function drawInto(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, draw: () => void): void {
  renderer.setRenderTarget(target);
  // Only the colours are needed afterwards. three would copy the depth out of the antialiased buffer as well, and a
  // phone's GPU would write that buffer, several samples a pixel, out to memory.
  target.depthBuffer = false;
  draw();
  target.depthBuffer = true;
  if (!renderer.capabilities.isWebGL2) return;
  const gl = renderer.getContext() as WebGL2RenderingContext; // (just asked)
  gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
}

export function createStage(canvas: HTMLCanvasElement, quality: Quality): Stage {
  skipDarkLights();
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

  const target = createTarget(renderer, quality.samples);
  const bloom = createBloom();
  const last = finalMaterial(target.texture, bloom.glow);
  const drawScreen = createScreenPass(renderer);
  const resolution = createResolution(quality.slowFrame);

  function resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, PIXEL_RATIO_MAX, WIDTH_MAX / innerWidth) * resolution.scale();
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    target.setSize(canvas.width, canvas.height);
    bloom.setSize(canvas.width, canvas.height);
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
    prepare: () => renderer.compile(scene, camera),
    render(feel, t) {
      last.uniforms.t.value = t % 10;
      last.uniforms.hurt.value = feel.hurt;
      last.uniforms.rush.value = feel.rush;
      last.uniforms.crit.value = feel.crit;
      drawInto(renderer, target, () => renderer.render(scene, camera));
      bloom.render(drawScreen, target.texture);
      drawScreen(last, null);
    },
    watchLoad(frameSec) {
      if (resolution.watch(frameSec)) resize();
    },
  };
}
