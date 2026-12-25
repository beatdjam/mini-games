// The renderer, the lights of the night, and the last pass over the picture.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { createAir } from './air.ts';
import { createBloom } from './bloom.ts';
import type { Stage } from './contract.ts';
import { createLastPass } from './lastPass.ts';
import { pickQuality, type Quality } from './quality.ts';
import { createResolution } from './resolution.ts';
import { createScreenPass } from './screenPass.ts';

export interface NightStage extends Stage {
  quality: Quality;
  renderer: THREE.WebGLRenderer;
  // The torch: a cone with shadows. `holdTorch` makes it follow an object that looks along its beam (-z); without one,
  // move `torchLight` and its target yourself.
  torchLight: THREE.SpotLight;
  holdTorch: (lamp: THREE.Object3D | null) => void;
  lightTorch: (on: boolean) => void;
  // Where the beam meets a wall, for the light that comes back from it. The school view fills it in.
  torchHit: { distance: number };
  moon: THREE.DirectionalLight;
  // The lamps of the rooms nearby, for whoever walks under them: the school's own surfaces have their light baked in.
  lamps: THREE.PointLight[];
  prepare: () => void; // builds every shader now, so that no new thing on screen holds up a frame
  drawn: { calls: number; triangles: number }; // in the last frame
}

const WIDTH_MAX = 2400; // never draws more pixels across than this
const NIGHT = 0x0a121d;
export const MOON_COLOR = 0x9fc0ff;
// the way the moonlight falls: from the north west, into the corridors
export const MOON_WAY = new THREE.Vector3(0.36, -0.62, 0.7).normalize();
const MOON_HALF = 23; // m: half the ground that the moon's shadows cover, around the camera
export const LAMP_LIGHTS = 3;
const TORCH = { power: 4.6, angle: 0.5, reach: 26, back: 0.42 }; // back: the light that comes back from a wall

function createMoon(scene: THREE.Scene, quality: Quality): THREE.DirectionalLight {
  const moon = new THREE.DirectionalLight(MOON_COLOR, 1.75);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality.moonMap, quality.moonMap);
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.03;
  moon.shadow.radius = 1.6;
  const half = MOON_HALF;
  Object.assign(moon.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 90 });
  scene.add(moon, moon.target);
  return moon;
}
function createTorch(scene: THREE.Scene, quality: Quality) {
  const torch = new THREE.SpotLight(COLOR.lamplight, TORCH.power, TORCH.reach, TORCH.angle, 0.75, 1.7);
  torch.castShadow = true;
  torch.shadow.mapSize.set(quality.torchMap, quality.torchMap);
  torch.shadow.camera.near = 0.25;
  torch.shadow.bias = -0.0012;
  torch.shadow.normalBias = 0.02;
  torch.shadow.radius = 1.8;
  torch.position.set(0, 1.4, 0);
  torch.target.position.set(0, 1.3, -1);
  const back = new THREE.PointLight(0xffe6c8, 0, 9, 1.6);
  scene.add(torch, torch.target, back);
  return { torch, back };
}
// What polished and metal things reflect: a dark room with a pale window on one side.
function environment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader:
      'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d;
void main(){
  vec3 n=normalize(d);
  vec3 c=mix(vec3(.012,.016,.024),vec3(.03,.045,.075),smoothstep(-.3,.8,n.y));
  vec2 w=abs(n.xy/max(-n.z,.01)-vec2(0.,.35))-vec2(1.1,.32);
  c+=vec3(.5,.72,1.05)*step(n.z,0.)*(1.-smoothstep(-.05,.08,max(w.x,w.y)));
  gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
}`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), material));
  return new THREE.PMREMGenerator(renderer).fromScene(scene, 0.02).texture;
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
  // Only the colours are needed afterwards: three would copy the depth out of the antialiased buffer as well.
  target.depthBuffer = false;
  draw();
  target.depthBuffer = true;
  if (!renderer.capabilities.isWebGL2) return;
  const gl = renderer.getContext() as WebGL2RenderingContext; // (just asked)
  gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
}

// three looks at 17 places of a shadow map for each pixel; nine, in a softer pattern, look the same here
function lightenShadows(): void {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const [from, to] = ['#if defined( SHADOWMAP_TYPE_PCF )', '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'].map(s =>
    chunk.indexOf(s),
  );
  if (from < 0 || to < from || chunk.includes('NINE')) return;
  const nine = `#if defined( SHADOWMAP_TYPE_PCF ) // NINE
      vec2 texelSize = vec2( shadowRadius ) / shadowMapSize;
      shadow = 0.;
      for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ )
        shadow += texture2DCompare( shadowMap, shadowCoord.xy + vec2( float( i ), float( j ) ) * texelSize, shadowCoord.z );
      shadow /= 9.;
    `;
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + nine + chunk.slice(to);
}

export function createStage(canvas: HTMLCanvasElement, quality: Quality = pickQuality()): NightStage {
  lightenShadows();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(NIGHT);
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 260);
  scene.fog = new THREE.FogExp2(NIGHT, 0.016);
  scene.environment = environment(renderer);
  scene.add(new THREE.HemisphereLight(0x54719c, 0x1a2230, 0.17));
  // (these come first of all the point lights: the surfaces of the school leave out the first LAMP_LIGHTS)
  const lamps = Array.from({ length: LAMP_LIGHTS }, () => new THREE.PointLight(0xe4eeff, 0, 8, 1.4));
  scene.add(...lamps);
  const moon = createMoon(scene, quality);
  const { torch, back } = createTorch(scene, quality);
  const air = createAir(scene, quality.dust);

  const target = createTarget(renderer, quality.samples);
  const bloom = createBloom();
  const last = createLastPass(target.texture, bloom.glow);
  const drawScreen = createScreenPass(renderer);
  const resolution = createResolution(quality.slowFrame);
  const feel = { hurt: 0, dread: 0, blink: 0 };
  const torchHit = { distance: 6 };
  const drawn = { calls: 0, triangles: 0 };
  let holder: THREE.Object3D | null = null;
  let torchOn = true;
  let power = 0; // the torch's, 0..1
  let t = 0;

  function resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, quality.pixelRatio, WIDTH_MAX / innerWidth) * resolution.scale();
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    target.setSize(canvas.width, canvas.height);
    bloom.setSize(canvas.width / 2, canvas.height / 2);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
  const texel = (MOON_HALF * 2) / quality.moonMap;
  function aimMoon(): void {
    // over the ground ahead of the camera, moved by whole texels so that the edges of the shadows do not crawl
    camera.getWorldDirection(ahead);
    eye.setFromMatrixPosition(camera.matrixWorld);
    eye.x += ahead.x * MOON_HALF * 0.5;
    eye.z += ahead.z * MOON_HALF * 0.5;
    right.set(0, 1, 0).cross(MOON_WAY).normalize();
    up.copy(MOON_WAY).cross(right);
    const [a, b, c] = [eye.dot(right), eye.dot(up), eye.dot(MOON_WAY)];
    moon.target.position
      .set(0, 0, 0)
      .addScaledVector(right, Math.round(a / texel) * texel)
      .addScaledVector(up, Math.round(b / texel) * texel)
      .addScaledVector(MOON_WAY, c);
    moon.position.copy(moon.target.position).addScaledVector(MOON_WAY, -45);
  }
  function aimTorch(dt: number): void {
    if (holder) {
      holder.updateWorldMatrix(true, false);
      torch.position.setFromMatrixPosition(holder.matrixWorld);
      ahead.set(0, 0, -1).transformDirection(holder.matrixWorld);
      torch.target.position.copy(torch.position).add(ahead);
    }
    power += ((torchOn ? 1 : 0) - power) * Math.min(1, dt * 26);
    // (the light stays in the scene when it is off: taking it out would build every shader again)
    // the eye gets used to a bright wall close by
    torch.intensity = TORCH.power * power * (0.1 + 0.9 * Math.min(1, torchHit.distance / 8));
    torch.shadow.autoUpdate = power > 0.01;
    ahead.copy(torch.target.position).sub(torch.position).normalize();
    const hit = Math.min(torchHit.distance, 12);
    back.position.copy(torch.position).addScaledVector(ahead, Math.max(0.3, hit - 0.7));
    back.intensity = (TORCH.back * power) / (1 + hit * 0.16);
  }

  return {
    scene,
    camera,
    feel,
    quality,
    renderer,
    torchLight: torch,
    torchHit,
    moon,
    lamps,
    drawn,
    holdTorch: lamp => {
      holder = lamp;
    },
    lightTorch: on => {
      torchOn = on;
    },
    prepare: () => renderer.compile(scene, camera),
    render(dt) {
      t += dt;
      if (dt > 0 && resolution.watch(dt)) resize();
      camera.updateMatrixWorld();
      aimMoon();
      aimTorch(dt || 1);
      air.update(camera, torch, power, t);
      renderer.info.reset();
      drawInto(renderer, target, () => renderer.render(scene, camera));
      drawn.calls = renderer.info.render.calls;
      drawn.triangles = renderer.info.render.triangles;
      bloom.render(drawScreen, target.texture);
      last.set(feel, t, camera.aspect);
      drawScreen(last.material, null);
    },
  };
}
